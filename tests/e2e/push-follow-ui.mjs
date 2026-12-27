/**
 * Follow button and /following in a real browser. The push service itself is replaced.
 * Needs a site built with NEXT_PUBLIC_APP_ENV=local and NEXT_PUBLIC_VAPID_PUBLIC_KEY, on the throwaway database:
 *   AGENT_TEST_DATABASE_URL=postgresql://...@localhost:5432/chayan_push_test PUSH_TEST_ORIGIN=http://127.0.0.1:3107 npm run test:e2e:push
 */
import assert from "node:assert/strict"
import { mkdirSync } from "node:fs"
import { PrismaClient } from "@prisma/client"
import { chromium } from "playwright"

const origin = process.env.PUSH_TEST_ORIGIN || "http://127.0.0.1:3107"
const databaseUrl = process.env.AGENT_TEST_DATABASE_URL ?? ""
assert.match(databaseUrl, /@(localhost|127\.0\.0\.1)(:\d+)?\/\w*test\w*(\?|$)/, "AGENT_TEST_DATABASE_URL must be a local test database")
const prisma = new PrismaClient({ datasourceUrl: databaseUrl })
const shots = process.env.PUSH_TEST_SCREENSHOTS
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/e2e-device"
const PHONE = { width: 360, height: 780 }

async function seed() {
  const category = await prisma.category.upsert({ where: { slug: "push" }, create: { name: "Push", slug: "push" }, update: {} })
  const department = await prisma.department.upsert({ where: { slug: "push" }, create: { name: "Staff Selection Commission", slug: "push" }, update: {} })
  await prisma.pushDevice.deleteMany()
  const base = { departmentId: department.id, categoryId: category.id }
  const job = { ...base, title: "SSC CGL Recruitment 2026", lastDate: new Date(Date.now() + 10 * 86_400_000), applyLink: "https://ssc.gov.in/apply" }
  const { id: jobId } = await prisma.job.upsert({ where: { slug: "e2e-cgl" }, create: { ...job, slug: "e2e-cgl" }, update: job })
  await prisma.result.upsert({ where: { slug: "e2e-cgl-result" }, create: { ...base, slug: "e2e-cgl-result", title: "SSC CGL Tier 1 Result 2026", jobId }, update: { jobId } })
  const exam = await prisma.exam.upsert({ where: { slug: "e2e-exam" }, create: { name: "SSC CGL", slug: "e2e-exam", categoryId: category.id }, update: {} })
  const event = { examId: exam.id, kind: "RESULT", title: "SSC CGL result", cycleYear: 2026, officialSite: "https://ssc.gov.in", published: true }
  await prisma.examEvent.upsert({ where: { slug: "e2e-cgl-result" }, create: { ...event, slug: "e2e-cgl-result" }, update: event })
}

function replacePushService(endpoint) {
  const subscription = { toJSON: () => ({ endpoint, keys: { p256dh: btoa("\x04".repeat(65)).replace(/=+$/, ""), auth: btoa("\x01".repeat(16)).replace(/=+$/, "") } }) }
  PushManager.prototype.getSubscription = async () => null
  PushManager.prototype.subscribe = async () => subscription
}

async function openContext(browser, { permission, init } = {}) {
  const context = await browser.newContext({ viewport: PHONE })
  if (permission) await context.grantPermissions(["notifications"], { origin })
  await context.addInitScript(() => localStorage.setItem("cj-tour-seen", "1"))
  await context.addInitScript(replacePushService, ENDPOINT)
  if (init) await context.addInitScript(init)
  const page = await context.newPage()
  const saves = []
  page.on("request", (request) => request.url().includes("/api/push/") && saves.push(request.method()))
  return { context, page, saves }
}

const follow = (page) => page.getByRole("button", { name: /^Follow:/ }).filter({ visible: true })
const following = (page) => page.getByRole("button", { name: /^Following\./ }).filter({ visible: true })
const shoot = async (page, name) => {
  if (!shots) return
  mkdirSync(shots, { recursive: true })
  await page.screenshot({ path: `${shots}/${name}.png` })
}
const storedFollows = () => prisma.pushFollow.count()

async function visitorFollowsAndStops(browser) {
  const { context, page, saves } = await openContext(browser, {
    permission: true,
    init: () => {
      let permission = sessionStorage.getItem("permission") ?? "default"
      window.permissionRequests = 0
      Object.defineProperty(Notification, "permission", { get: () => permission })
      Notification.requestPermission = async () => {
        window.permissionRequests++
        sessionStorage.setItem("permission", (permission = "granted"))
        return permission
      }
    },
  })
  await page.goto(`${origin}/apply/e2e-cgl`)
  await follow(page).waitFor()
  await page.waitForTimeout(1500)
  assert.equal(await page.evaluate(() => window.permissionRequests), 0, "Opening a page never asks for permission")
  assert.deepEqual(saves, [], "Opening a page never calls the push API")
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "No horizontal overflow at 360px")
  await follow(page).scrollIntoViewIfNeeded()
  await shoot(page, "job")

  await follow(page).click()
  await page.getByRole("heading", { name: "Get alerts on this device" }).waitFor()
  await page.waitForTimeout(600)
  await shoot(page, "sheet")
  await page.getByRole("button", { name: "Turn on alerts" }).click()
  await following(page).waitFor()
  assert.equal(await storedFollows(), 1)
  const titles = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title))
  assert.deepEqual(titles, ["Alerts are on"])

  saves.length = 0
  await page.reload()
  await following(page).waitFor()
  assert.deepEqual(saves, [], "The list is read from the device")

  await page.goto(`${origin}/result/e2e-cgl-result`)
  await following(page).waitFor()
  await page.goto(`${origin}/exams/e2e-cgl-result`)
  await follow(page).click()
  await following(page).waitFor()
  assert.equal(await storedFollows(), 2)

  await page.goto(`${origin}/following`)
  await page.getByRole("link", { name: "SSC CGL Recruitment 2026" }).waitFor()
  await shoot(page, "following")
  await page.getByRole("button", { name: "Stop alerts for SSC CGL Recruitment 2026" }).click()
  await page.getByText("Alerts stopped").waitFor()
  assert.equal(await storedFollows(), 1)
  await page.getByRole("button", { name: "Undo" }).click()
  await page.getByRole("link", { name: "SSC CGL Recruitment 2026" }).waitFor()
  assert.equal(await storedFollows(), 2)
  await page.getByRole("button", { name: "Stop all alerts" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Stop all alerts" }).click()
  await page.getByText("You follow nothing yet").waitFor()
  assert.equal(await prisma.pushDevice.count(), 0, "Stopping everything deletes the device")
  await context.close()
}

async function failedSaveKeepsButton(browser) {
  const { context, page } = await openContext(browser, { permission: true, init: () => Object.defineProperty(Notification, "permission", { get: () => "granted" }) })
  await page.route("**/api/push/follow", (route) => route.fulfill({ status: 503, json: { success: false } }))
  await page.goto(`${origin}/apply/e2e-cgl`)
  await follow(page).click()
  await page.getByText("Your alerts were not changed").waitFor()
  await follow(page).waitFor()
  await context.close()
}

async function helpIsShown(browser, init, text) {
  const { context, page, saves } = await openContext(browser, { init })
  await page.goto(`${origin}/apply/e2e-cgl`)
  await follow(page).click()
  await page.getByText(text).waitFor()
  assert.equal(await page.getByRole("button", { name: "Turn on alerts" }).count(), 0)
  assert.deepEqual(saves, [])
  await context.close()
}

async function workerShowsPushAndOpensPage(browser) {
  const { context, page } = await openContext(browser, { permission: true })
  await page.goto(`${origin}/following`)
  await page.evaluate(async () => { await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready })
  const session = await context.newCDPSession(page)
  const registration = new Promise((resolve) => session.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => registrations[0] && resolve(registrations[0].registrationId)))
  await session.send("ServiceWorker.enable")
  const message = { title: "Result is out", body: "SSC CGL", path: "/result/e2e-cgl-result?utm_source=push", tag: "result:1" }
  await session.send("ServiceWorker.deliverPushMessage", { origin, registrationId: await registration, data: JSON.stringify(message) })
  const shown = await page.waitForFunction(async () => {
    const [notification] = await (await navigator.serviceWorker.ready).getNotifications()
    return notification && { title: notification.title, body: notification.body, path: notification.data.path }
  })
  assert.deepEqual(await shown.jsonValue(), { title: message.title, body: message.body, path: message.path })
  await context.close()
}

async function main() {
  await seed()
  const browser = await chromium.launch({ headless: true, channel: "chromium" })
  try {
    await visitorFollowsAndStops(browser)
    await failedSaveKeepsButton(browser)
    await helpIsShown(browser, () => Object.defineProperty(Notification, "permission", { get: () => "denied" }), "Notifications are blocked for ChayanJobs")
    await helpIsShown(browser, () => delete window.PushManager, "This browser can’t show alerts")
    await workerShowsPushAndOpensPage(browser)
    console.log("Push follow UI: all checks passed")
  } finally {
    await browser.close()
    await prisma.$disconnect()
  }
}

await main()
