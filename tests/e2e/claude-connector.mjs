/**
 * Connects to a running copy of the site the way Claude does and checks every gate.
 * Needs a throwaway database: MCP_TEST_DATABASE_URL must name one ending in "_e2e".
 */
import assert from "node:assert/strict"
import { createHash, randomBytes } from "node:crypto"
import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"
import { generateSync } from "otplib"
import { chromium } from "playwright"

const ORIGIN = process.env.MCP_TEST_ORIGIN || "http://localhost:3100"
const DATABASE_URL = process.env.MCP_TEST_DATABASE_URL ?? ""
const SHOTS = process.env.MCP_TEST_SCREENSHOTS
const CALLBACK = "http://localhost:51999/callback"
const EMAIL = "mcp-e2e-owner@example.com"
const PASSWORD = "Correct-horse-42"
const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"
const STEP_MS = 30_000

assert.match(DATABASE_URL, /_e2e$/, "MCP_TEST_DATABASE_URL must name a throwaway database ending in _e2e")
const prisma = new PrismaClient({ datasourceUrl: DATABASE_URL })

const passed = (what) => console.log(`ok  ${what}`)
const postForm = (path, fields) => fetch(`${ORIGIN}${path}`, { method: "POST", body: new URLSearchParams(fields) })

async function createOwner() {
  await prisma.user.deleteMany({ where: { email: EMAIL } })
  return prisma.user.create({
    data: { email: EMAIL, name: "E2E Owner", password: await bcrypt.hash(PASSWORD, 10), role: "SUPER_ADMIN", emailVerified: new Date(), twoFactorEnabled: true, twoFactorSecret: SECRET },
  })
}

/** Each code works once, so a second sign-in step waits for the next one. */
let lastStep = 0
async function nextCode() {
  while (Math.floor(Date.now() / STEP_MS) === lastStep) await new Promise((resolve) => setTimeout(resolve, 500))
  lastStep = Math.floor(Date.now() / STEP_MS)
  return generateSync({ secret: SECRET })
}

async function discover() {
  const unauthorized = await fetch(`${ORIGIN}/api/mcp`, { method: "POST" })
  assert.equal(unauthorized.status, 401)
  const metadataUrl = unauthorized.headers.get("www-authenticate").match(/resource_metadata="([^"]+)"/)[1]
  const resource = await (await fetch(metadataUrl)).json()
  assert.equal(resource.resource, `${ORIGIN}/api/mcp`)
  const server = await (await fetch(`${resource.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json()
  passed("a stranger gets 401 and Claude finds the sign-in address")
  return server
}

async function register(server) {
  const send = (redirect_uris) => fetch(server.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris }) })
  assert.equal((await send(["https://evil.example/callback"])).status, 400)
  passed("another site cannot register")
  return (await (await send([CALLBACK])).json()).client_id
}

async function screenshot(page, name) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
}

async function signIn(page) {
  await page.waitForURL(/\/login/)
  await page.getByLabel("Email", { exact: true }).fill(EMAIL)
  await page.locator('input[name="password"]').fill(PASSWORD)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await page.getByLabel("Authentication code").fill(await nextCode())
  await page.getByRole("button", { name: "Verify" }).click()
}

async function approveInBrowser(page, server, clientId) {
  const verifier = randomBytes(48).toString("base64url")
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: CALLBACK,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    state: "e2e-state",
    resource: `${ORIGIN}/api/mcp`,
  })
  await page.goto(`${server.authorization_endpoint}?${params}`)
  await signIn(page)
  await page.getByRole("heading", { name: "Connect Claude to ChayanJobs?" }).waitFor()
  passed("signing in returns to the approval page")
  assert.equal(await page.getByText("Advertisement").count(), 0, "The approval page must not load ads")
  await screenshot(page, "consent")

  await page.getByLabel(/authenticator/i).fill("000000")
  await page.getByRole("button", { name: "Allow Claude" }).click()
  await page.getByRole("alert").filter({ hasText: "That code is wrong" }).waitFor()
  passed("a wrong code does not connect")

  const returned = page.waitForRequest((request) => request.url().startsWith(CALLBACK))
  await page.getByLabel(/authenticator/i).fill(await nextCode())
  await page.getByRole("button", { name: "Allow Claude" }).click()
  const answer = new URL((await returned).url())
  assert.equal(answer.searchParams.get("state"), "e2e-state")
  passed("a right code returns to Claude")
  return { code: answer.searchParams.get("code"), verifier }
}

async function exchange(server, clientId, { code, verifier }) {
  const response = await fetch(server.token_endpoint, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: clientId, code, redirect_uri: CALLBACK, code_verifier: verifier }),
  })
  assert.equal(response.status, 200, await response.clone().text())
  return response.json()
}

async function refreshAtOnce(server, clientId, tokens) {
  const refresh = () => fetch(server.token_endpoint, { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", client_id: clientId, refresh_token: tokens.refresh_token }) })
  const answers = await Promise.all([refresh(), refresh(), refresh()])
  const accepted = answers.filter(({ status }) => status === 200)
  assert.equal(accepted.length, 1)
  passed("of three refreshes at once, exactly one gets new tokens")
  return accepted[0].json()
}

let accessToken = ""
let requestId = 0
function rpc(method, params) {
  return fetch(`${ORIGIN}/api/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++requestId, method, params }),
  })
}

async function callTool(name, args = {}) {
  const response = await rpc("tools/call", { name, arguments: args })
  assert.equal(response.status, 200)
  const { result, error } = await response.json()
  assert.ok(result, JSON.stringify(error))
  return { failed: result.isError === true, text: result.content[0].text }
}

async function mustRun(tool, operation, input) {
  const { failed, text } = await callTool(tool, { operation, input })
  assert.equal(failed, false, `${operation}: ${text}`)
  return JSON.parse(text).result
}

const NEEDS_INPUT = /\.(get|page|proposal|preview_source|catalog)$|^districts\.list$/

async function readEverything() {
  const people = await prisma.user.findMany({ select: { email: true, phone: true } })
  const personal = people.flatMap(({ email, phone }) => [email, phone]).filter(Boolean)
  const { areas } = JSON.parse((await callTool("list_operations")).text)
  const problems = []
  let count = 0
  for (const { area } of areas) {
    const { operations } = JSON.parse((await callTool("list_operations", { area })).text)
    for (const { name } of operations.filter(({ name, tool }) => tool === "admin_read" && !NEEDS_INPUT.test(name))) {
      const { failed, text } = await callTool("admin_read", { operation: name, input: {} })
      count += 1
      if (failed) problems.push(`${name}: ${text}`)
      if (personal.some((value) => text.includes(value))) problems.push(`${name}: returned a user's contact details`)
    }
  }
  const overview = await callTool("admin_overview")
  assert.equal(overview.failed, false, overview.text)
  console.log(`    ${count} read operations; ${problems.length} problems`)
  for (const problem of problems) console.log(`    - ${problem}`)
  return problems
}

async function managePost(owner) {
  const [{ id: categoryId }, { id: departmentId }] = [await prisma.category.findFirstOrThrow(), await prisma.department.findFirstOrThrow()]
  const slug = `mcp-e2e-${Date.now()}`
  const created = await mustRun("admin_write", "gov_jobs.create", { data: { title: "MCP end to end test post", slug, categoryId, departmentId } })
  const { id } = created.data
  assert.equal((await prisma.job.findUniqueOrThrow({ where: { id } })).moderation, "PENDING")
  passed("a new post waits for review")

  await mustRun("admin_write", "gov_jobs.update", { id, changes: { title: "MCP edited title" } })
  const edited = (await mustRun("admin_read", "gov_jobs.get", { id })).data
  assert.deepEqual([edited.title, edited.slug], ["MCP edited title", slug])
  passed("an edit keeps the other fields")

  const wrongTool = await callTool("admin_write", { operation: "gov_jobs.delete", input: { id } })
  assert.equal(wrongTool.failed, true)
  await mustRun("admin_delete", "gov_jobs.delete", { id })
  assert.equal(await prisma.job.findUnique({ where: { id } }), null)
  assert.ok((await prisma.log.count({ where: { userId: owner.id, action: { startsWith: "CLAUDE_" } } })) >= 4)
  passed("deleting works only through its own tool, and everything is logged")
}

async function checkAdminPage(page, server, tokens, clientId) {
  await page.goto(`${ORIGIN}/admin/claude`)
  await page.getByText("Claude Code on a computer", { exact: true }).waitFor()
  await screenshot(page, "admin")
  await page.setViewportSize({ width: 360, height: 780 })
  await screenshot(page, "admin-phone")
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "The page scrolls sideways on a phone")
  await page.getByRole("button", { name: "Disconnect" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Disconnect" }).click()
  await page.getByText("Claude is not connected").waitFor()
  assert.equal((await rpc("tools/list")).status, 401)
  const refreshed = await postForm(new URL(server.token_endpoint).pathname, { grant_type: "refresh_token", client_id: clientId, refresh_token: tokens.refresh_token })
  assert.equal(refreshed.status, 400)
  passed("disconnecting in the admin panel ends access at once")
}

async function main() {
  const owner = await createOwner()
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage()
    await page.route(`${CALLBACK}**`, (route) => route.fulfill({ status: 200, body: "back in Claude" }))
    const server = await discover()
    const clientId = await register(server)
    const approval = await approveInBrowser(page, server, clientId)
    const tokens = await refreshAtOnce(server, clientId, await exchange(server, clientId, approval))
    accessToken = tokens.access_token
    const problems = await readEverything()
    await managePost(owner)
    await checkAdminPage(page, server, tokens, clientId)
    assert.equal(problems.length, 0, "Some read operations failed")
    passed("every read operation works and shows no user's contact details")
  } finally {
    await browser.close()
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
