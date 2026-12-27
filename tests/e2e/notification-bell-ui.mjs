/**
 * The header bell. Reads only: answers of the signed-in user are replaced.
 *   BELL_TEST_ORIGIN=http://localhost:3000 node tests/e2e/notification-bell-ui.mjs
 */
import assert from "node:assert/strict"
import { chromium } from "playwright"

const origin = process.env.BELL_TEST_ORIGIN || "http://localhost:3000"
const shots = process.env.BELL_TEST_SCREENSHOTS
const bell = (page, name) => page.locator("header").getByRole(name.role, { name: name.label }).filter({ visible: true })
const shoot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png`, clip: { x: 0, y: 0, width: page.viewportSize().width, height: 420 } })
const notices = (count) => ({ success: true, data: Array.from({ length: count }, (_, i) => ({ createdAt: `2020-01-0${i + 1}T00:00:00.000Z` })) })

async function open(browser, { width = 1280, colorScheme = "light" } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme })
  await context.addInitScript((theme) => { localStorage.setItem("cj-tour-seen", "1"); localStorage.setItem("theme", theme) }, colorScheme)
  return { context, page: await context.newPage() }
}

async function guestSeesCountUntilOpened(browser, options, name) {
  const { context, page } = await open(browser, options)
  await page.route("**/api/notifications?limit=10", (route) => route.fulfill({ json: notices(5) }))
  await page.goto(`${origin}/terms`)
  await bell(page, { role: "link", label: "5 new notifications" }).waitFor()
  await shoot(page, name)
  await bell(page, { role: "link", label: "5 new notifications" }).click()
  await page.waitForURL("**/notifications")
  await bell(page, { role: "link", label: /^Notifications$/ }).waitFor()
  await page.goto(`${origin}/terms`)
  await bell(page, { role: "link", label: /^Notifications$/ }).waitFor()
  await context.close()
}

async function userMarksAllRead(browser) {
  const { context, page } = await open(browser)
  let unread = 12
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { user: { id: "u1", name: "Test", role: "USER" }, expires: "2099-01-01T00:00:00.000Z" } }))
  await page.route("**/api/user/notifications**", (route) => {
    if (route.request().method() === "PUT") unread = 0
    const data = [{ id: "n1", type: "GENERAL", title: "New reply", slug: "x", message: null, read: unread === 0, createdAt: "2026-12-28T00:00:00.000Z" }]
    return route.fulfill({ json: { success: true, data, unreadCount: unread } })
  })
  await page.goto(`${origin}/terms`)
  await bell(page, { role: "button", label: "9+ new notifications" }).click()
  await page.getByText("New reply").waitFor()
  await page.waitForTimeout(400)
  await shoot(page, "bell-user")
  await page.getByRole("button", { name: "Mark all 12 as read" }).click()
  await page.getByRole("button", { name: "Mark all 12 as read" }).waitFor({ state: "detached" })
  assert.equal(unread, 0)
  await context.close()
}

const browser = await chromium.launch()
try {
  await guestSeesCountUntilOpened(browser, {}, "bell-desktop")
  await guestSeesCountUntilOpened(browser, { width: 360 }, "bell-phone")
  await guestSeesCountUntilOpened(browser, { colorScheme: "dark" }, "bell-dark")
  await userMarksAllRead(browser)
  console.log("Notification bell UI: all checks passed")
} finally {
  await browser.close()
}
