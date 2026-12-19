// Needs a local server started with NEXT_PUBLIC_APP_ENV=production and a throwaway AUTH_SECRET
// (same value in ADS_TEST_AUTH_SECRET). Saves are answered here, so ad settings are not changed.
// Two temporary accounts are added to the local database and removed at the end.
import assert from "node:assert/strict"
import { PrismaClient } from "@prisma/client"
import { encode } from "next-auth/jwt"
import { chromium } from "playwright"

const origin = process.env.ADS_TEST_ORIGIN || "http://127.0.0.1:3117"
const secret = process.env.ADS_TEST_AUTH_SECRET
const shots = process.env.ADS_TEST_SHOTS
assert.ok(secret, "Set ADS_TEST_AUTH_SECRET")

const prisma = new PrismaClient()
assert.match(new URL(process.env.DATABASE_URL).hostname, /^(localhost|127\.0\.0\.1)$/, "Only run this against a local database")
const userId = (role) => `ads-e2e-${role.toLowerCase()}`
const emailOf = (role) => `${userId(role)}@test.invalid`
const ROLES = ["SUPER_ADMIN", "ADMIN"]
const removeUsers = () => prisma.user.deleteMany({ where: { id: { in: ROLES.map(userId) } } })

const COOKIE = "authjs.session-token"
const KEY = "a".repeat(32)
const VERTICAL_CODE = `<script>atOptions = { 'key' : '${KEY}', 'format' : 'iframe', 'height' : 600, 'width' : 160, 'params' : {} };</script><script src="https://bauval.org/22/${KEY}"></script>`

async function openManager(browser, role, width = 1440) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, isMobile: width < 640 })
  const token = { id: userId(role), name: "Ads test", email: emailOf(role), role, authAt: Date.now() }
  await context.addCookies([{ name: COOKIE, value: await encode({ token, secret, salt: COOKIE }), url: origin }])
  const page = await context.newPage()
  const errors = []
  const saves = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.route("**/*", (route) => (new URL(route.request().url()).origin === origin ? route.continue() : route.abort()))
  await page.route("**/api/admin/ads*", (route) => {
    if (route.request().method() !== "PUT") return route.continue()
    const settings = route.request().postDataJSON()
    saves.push(settings)
    return route.fulfill({ json: { success: true, settings, updatedAt: new Date().toISOString() } })
  })
  await page.goto(`${origin}/admin/ads`, { waitUntil: "load" })
  return { context, page, errors, saves }
}

async function choose(page, label, option) {
  await page.getByRole("combobox", { name: label }).click()
  await page.getByRole("option", { name: option, exact: true }).click()
}

const browser = await chromium.launch()
try {
  await removeUsers()
  await prisma.user.createMany({ data: ROLES.map((role) => ({ id: userId(role), name: "Ads test", email: emailOf(role), role })) })
  const { context, page, errors, saves } = await openManager(browser, "SUPER_ADMIN")
  await page.getByRole("heading", { name: "Ads manager", level: 1 }).waitFor()
  await page.getByRole("combobox", { name: "Page", exact: true }).waitFor()
  if (shots) await page.screenshot({ path: `${shots}/manager-placements.png`, fullPage: true })

  await page.getByRole("tab", { name: "Your ads" }).click()
  await page.getByLabel("Adsterra code").fill("hello")
  await page.getByRole("button", { name: "Add ad" }).click()
  await page.getByText("Paste the full code from Adsterra").waitFor()
  if (shots) await page.screenshot({ path: `${shots}/manager-units.png`, fullPage: true })
  await page.getByLabel("Adsterra code").fill(VERTICAL_CODE)
  await page.getByLabel("Name (optional)").fill("Tall banner")
  await page.getByRole("button", { name: "Add ad" }).click()

  await page.getByRole("tab", { name: "Placements" }).click()
  await choose(page, "Right of the cards, Large screen", "Tall banner")
  await choose(page, "Inside the content, Phone and tablet", "Native banner")
  await page.getByText("A native ad can show only once per page").waitFor()
  assert.ok(await page.getByRole("button", { name: "Save changes" }).isDisabled(), "a repeated native ad can't be saved")
  await choose(page, "Inside the content, Phone and tablet", "No ad")
  await page.getByRole("button", { name: "Copy to all detail pages" }).click()
  await page.getByRole("tab", { name: "General" }).click()
  if (shots) await page.screenshot({ path: `${shots}/manager-general.png`, fullPage: true })
  await page.getByRole("button", { name: "Save changes" }).click()
  await page.getByText("Ad settings saved").waitFor()
  assert.equal(await page.getByText("You have unsaved changes").count(), 0)
  assert.equal(saves.length, 1)
  for (const type of ["job", "result", "blog-post"]) {
    assert.equal(saves[0].placements[type].gutter.wide, KEY)
    assert.equal(saves[0].placements[type].content.phone, "off")
  }
  assert.deepEqual(errors, [])
  await context.close()

  const phone = await openManager(browser, "SUPER_ADMIN", 360)
  await phone.page.getByRole("combobox", { name: "Page", exact: true }).waitFor()
  assert.ok((await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, "no sideways scroll on a phone")
  if (shots) await phone.page.screenshot({ path: `${shots}/manager-phone.png` })
  await phone.context.close()

  const admin = await openManager(browser, "ADMIN")
  await admin.page.waitForURL("**/admin/dashboard")
  assert.equal(await admin.page.getByRole("link", { name: "Ads manager" }).count(), 0, "admins don't see the menu item")
  assert.equal((await admin.context.request.get(`${origin}/api/admin/ads`)).status(), 403)
  await admin.context.close()
  console.log("Ads manager UI checks passed")
} finally {
  await browser.close()
  await removeUsers()
  await prisma.$disconnect()
}
