/**
 * Countries in the Jobs menu, the phone menu and on the home page. Reads only.
 *   MENU_TEST_ORIGIN=http://localhost:3000 node tests/e2e/country-menu-ui.mjs
 */
import assert from "node:assert/strict"
import { chromium } from "playwright"

const origin = process.env.MENU_TEST_ORIGIN || "http://localhost:3000"
const shots = process.env.MENU_TEST_SCREENSHOTS
const shoot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }) }

async function open(browser, viewport, path) {
  const context = await browser.newContext({ viewport })
  await context.addInitScript(() => localStorage.setItem("ChayanJobs_tour_v4_seen", "1"))
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  const asked = []
  page.on("request", (request) => { if (request.url().includes("/api/private-jobs?")) asked.push(new URL(request.url()).searchParams.get("country")) })
  // The page asks who is signed in once its buttons work. Waiting for silence fails when an ad or a busy computer is slow.
  await Promise.all([page.waitForResponse((response) => response.url().includes("/api/auth/session")), page.goto(`${origin}${path}`, { waitUntil: "load" })])
  await page.waitForTimeout(500)
  return { context, page, asked }
}

const jobsMenu = async (page) => {
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Jobs" }).click()
  return page.getByRole("region", { name: "Private jobs in other countries" })
}

/** The list asked for this country, and the address still says so after the filters settle. */
async function assertCountry(page, asked, code) {
  await page.waitForURL(new RegExp(`/private-jobs\\?country=${code}`))
  await page.waitForTimeout(1200)
  assert.equal(new URL(page.url()).searchParams.get("country"), code)
  assert.equal(asked.at(-1), code, `The list shows ${asked.at(-1)}, not ${code}`)
}

const browser = await chromium.launch()
try {
  const desktop = await open(browser, { width: 1280, height: 900 }, "/")
  const menu = await jobsMenu(desktop.page)
  assert.equal(await menu.getByRole("listitem").count(), 12)
  const links = await desktop.page.locator(".nav-panel a").evaluateAll((all) => all.map((a) => a.getAttribute("href")))
  assert.equal(new Set(links.filter((href) => href !== "/private-jobs")).size, links.filter((href) => href !== "/private-jobs").length, "No link twice")
  const panel = await desktop.page.locator(".nav-panel").boundingBox()
  assert.ok(panel.x >= 0 && panel.x + panel.width <= 1280 && panel.y + panel.height <= 720, `The menu must fit a small laptop: ${JSON.stringify(panel)}`)
  const answers = await Promise.all(links.map(async (href) => [href, (await desktop.context.request.get(`${origin}${href}`)).status()]))
  // Which sectors exist depends on the database, so a missing one is only reported.
  for (const [href, status] of answers) if (status !== 200) console.log(`     ${href} answered ${status}`)
  assert.deepEqual(answers.filter(([href, status]) => status !== 200 && !href.startsWith("/category/")), [])
  await shoot(desktop.page, "menu-desktop")
  await menu.getByRole("link", { name: "Germany" }).click()
  await assertCountry(desktop.page, desktop.asked, "DE")
  console.log("ok   menu opens a country")
  await (await jobsMenu(desktop.page)).getByRole("link", { name: "Canada" }).click()
  await assertCountry(desktop.page, desktop.asked, "CA")
  console.log("ok   menu changes the country on the same page")
  await desktop.context.close()

  const phone = await open(browser, { width: 360, height: 780 }, "/")
  const section = phone.page.locator("section", { has: phone.page.getByRole("heading", { name: "Private jobs in other countries" }) })
  await section.scrollIntoViewIfNeeded()
  await shoot(phone.page, "home-countries-phone")
  const spilling = await section.locator("li a").evaluateAll((tiles) => tiles.filter((t) => t.scrollWidth > t.clientWidth).map((t) => t.textContent))
  assert.deepEqual(spilling, [])
  await phone.page.getByRole("button", { name: "Open menu" }).click()
  const link = phone.page.getByRole("dialog").getByRole("link", { name: "Singapore" })
  await link.scrollIntoViewIfNeeded()
  await phone.page.waitForTimeout(400)
  await shoot(phone.page, "menu-phone")
  await link.click()
  await assertCountry(phone.page, phone.asked, "SG")
  console.log("ok   phone menu and home section")
} finally {
  await browser.close()
}
