/**
 * Header: nothing may overlap or leave the screen, at any width, text size or
 * login state, in every browser engine. Also checks the three menus. Reads only.
 *   HEADER_TEST_ORIGIN=http://localhost:3000 node tests/e2e/header-ui.mjs
 * HEADER_TEST_BROWSER=chromium|firefox|webkit picks the engine; HEADER_TEST_EXE runs an installed
 * Chromium browser such as Brave. HEADER_TEST_SCREENSHOTS=<folder> saves pictures.
 */
import assert from "node:assert/strict"
import * as playwright from "playwright"

const origin = process.env.HEADER_TEST_ORIGIN || "http://localhost:3000"
const engine = process.env.HEADER_TEST_BROWSER || "chromium"
const shots = process.env.HEADER_TEST_SCREENSHOTS
const WIDTHS = [320, 360, 390, 480, 640, 768, 1000, 1024, 1100, 1200, 1264, 1280, 1295, 1366, 1440, 1536, 1600, 1920, 2560]
const LOOKS = {
  normal: "",
  "large text": "html { font-size: 20px !important }",
  "very large text": "html { font-size: 24px !important }",
  "smallest text 16px": "header a, header button, header span { font-size: max(16px, 1em) !important }",
  "wide font": "header * { font-family: Verdana, sans-serif !important }",
}
const USER = { user: { id: "u1", name: "Test Person", email: "test@example.com", role: "USER" }, expires: "2099-01-01T00:00:00.000Z" }

/** Runs in the page. */
const findProblems = () => {
  const header = document.querySelector("header")
  const items = [...header.querySelectorAll("a, button")]
    .map((node) => ({ node, name: (node.getAttribute("aria-label") || node.textContent).trim().slice(0, 16), box: node.getBoundingClientRect() }))
    .filter(({ box }) => box.width > 0 && box.height > 0)
  const problems = []
  const width = document.documentElement.clientWidth
  items.forEach((a, i) => {
    if (a.box.right > width + 0.5 || a.box.left < -0.5) problems.push(`${a.name} leaves the screen`)
    // The logo's name moves out of sight as a whole when it does not fit.
    if (a.node.scrollWidth > a.node.clientWidth + 1 && !a.node.matches('[role="search"], [aria-label*="otification"], [aria-label="ChayanJobs home"]')) problems.push(`${a.name} is cut off`)
    if (a.box.width < a.box.height - 1) problems.push(`${a.name} is squeezed`)
    for (const b of items.slice(i + 1)) {
      const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left)
      const y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)
      if (x > 0.5 && y > 0.5) problems.push(`${a.name} covers ${b.name} by ${Math.round(x)}px`)
    }
  })
  return problems
}

const browser = await playwright[engine].launch({ executablePath: process.env.HEADER_TEST_EXE || undefined })
try {
  const problems = []
  for (const session of [null, USER]) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    await context.addInitScript(() => localStorage.setItem("ChayanJobs_tour_v4_seen", "1"))
    const page = await context.newPage()
    if (session) await page.route("**/api/auth/session", (route) => route.fulfill({ json: session }))
    await page.goto(`${origin}/about`, { waitUntil: "load" })
    await page.getByRole(...(session ? ["button", { name: "Open account menu" }] : ["link", { name: "Log in" }])).first().waitFor()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    for (const [look, css] of Object.entries(LOOKS)) {
      const style = await page.addStyleTag({ content: css || "/* as designed */" })
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 720 })
        await page.waitForTimeout(40)
        for (const problem of await page.evaluate(findProblems)) problems.push(`${session ? "signed in" : "signed out"}, ${look}, ${width}px: ${problem}`)
        if (look === "normal" && width >= 360) {
          const isNameShown = await page.locator('header [aria-label="ChayanJobs home"]').evaluate((logo) => logo.lastElementChild.getBoundingClientRect().top < logo.getBoundingClientRect().bottom)
          if (!isNameShown) problems.push(`${session ? "signed in" : "signed out"}, ${width}px: the logo has lost its name`)
        }
        if (shots && !session && look === "normal" && [320, 360, 1280, 1536].includes(width)) await page.screenshot({ path: `${shots}/header-${width}.png`, clip: { x: 0, y: 0, width, height: 130 } })
      }
      await style.evaluate((node) => node.remove())
    }
    await context.close()
  }
  assert.deepEqual(problems, [])
  console.log(`ok   ${engine}: ${WIDTHS.length * Object.keys(LOOKS).length * 2} header layouts`)

  const page = await browser.newPage({ viewport: { width: 1280, height: 640 } })
  await page.addInitScript(() => localStorage.setItem("ChayanJobs_tour_v4_seen", "1"))
  await page.goto(`${origin}/about`, { waitUntil: "load" })
  await page.waitForTimeout(800)
  for (const label of ["Jobs", "Tools", "More"]) {
    await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: label }).click()
    const panel = page.locator(".nav-panel")
    const box = await panel.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= 1280 && box.y + box.height <= 640, `${label} menu leaves the screen`)
    assert.ok(box.y >= 60, `${label} menu opens below the header`)
    if (shots && engine === "chromium") await page.screenshot({ path: `${shots}/menu-${label}.png` })
    const links = await panel.locator("a").evaluateAll((all) => all.map((a) => a.getAttribute("href")))
    const answers = await Promise.all(links.map(async (href) => [href, (await page.request.get(`${origin}${href}`)).status()]))
    // Which sectors exist depends on the database.
    assert.deepEqual(answers.filter(([href, status]) => status !== 200 && !href.startsWith("/category/")), [])
    await page.keyboard.press("Escape")
    await panel.waitFor({ state: "detached" })
  }
  console.log(`ok   ${engine}: menus fit and every link opens`)
} finally {
  await browser.close()
}
