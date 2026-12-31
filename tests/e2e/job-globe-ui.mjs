/**
 * The jobs globe on the home page in a real browser. Reads only; its counts are
 * replaced by fixed ones, except in the check that compares them with the lists.
 *   GLOBE_TEST_ORIGIN=http://localhost:3000 node tests/e2e/job-globe-ui.mjs
 * GLOBE_TEST_ONLY=phone,counts runs only those checks. GLOBE_TEST_SCREENSHOTS=<folder> saves pictures.
 */
import assert from "node:assert/strict"
import { chromium } from "playwright"
import sharp from "sharp"

const origin = process.env.GLOBE_TEST_ORIGIN || "http://localhost:3000"
const shots = process.env.GLOBE_TEST_SCREENSHOTS
const PHONE = { width: 360, height: 780 }
/** The Control key in Chrome's own input commands. */
const CONTROL_KEY = 2
const DESKTOP = { width: 1280, height: 900 }
const SAMPLE = {
  cities: [
    ["US", "San Francisco", 37.77, -122.42, 4328], ["IN", "Bengaluru", 12.97, 77.59, 1479], ["US", "New York", 40.71, -74.01, 2453],
    ["IN", "Hyderabad", 17.38, 78.46, 221], ["IN", "Gurugram", 28.46, 77.03, 182], ["IN", "Pune", 18.52, 73.86, 173],
    ["IN", "Mumbai", 19.07, 72.88, 144], ["IN", "Noida", 28.58, 77.33, 115], ["IN", "Chennai", 13.09, 80.28, 93], ["IN", "Delhi", 28.65, 77.23, 30],
    ["IN", "Kochi", 9.94, 76.26, 7], ["IN", "Kolkata", 22.56, 88.36, 3], ["SG", "Singapore", 1.29, 103.85, 1000], ["GB", "London", 51.51, -0.13, 1400],
    ["JP", "Tokyo", 35.69, 139.69, 480], ["AU", "Sydney", -33.87, 151.21, 300], ["MY", "Kuala Lumpur", 3.14, 101.69, 350], ["DE", "Berlin", 52.52, 13.41, 260],
  ],
  states: [["Bihar", "bihar", 25.75, 85.75, 21], ["Rajasthan", "rajasthan", 26.58, 73.84, 40]],
  districts: [["Gaya", "gaya", "Bihar", "bihar", 24.7, 84.8, 5]],
}

const isGlobeDownload = (url) => /\/globe\/earth|\/api\/jobs\/map/.test(url)

async function open(browser, viewport, { theme = "light", reducedMotion = "no-preference", mapReply, realData = false } = {}) {
  const isPhone = viewport === PHONE
  const context = await browser.newContext({ viewport, colorScheme: theme, reducedMotion, hasTouch: isPhone, isMobile: isPhone })
  await context.addInitScript((value) => { localStorage.setItem("ChayanJobs_tour_v4_seen", "1"); localStorage.setItem("theme", value) }, theme)
  const page = await context.newPage()
  const requests = []
  const problems = []
  page.on("request", (request) => requests.push(request.url()))
  page.on("pageerror", (error) => problems.push(String(error)))
  if (!realData) await page.route("**/api/jobs/map", mapReply ?? ((route) => route.fulfill({ json: { success: true, data: SAMPLE } })))
  page.setDefaultTimeout(15_000)
  await page.goto(origin, { waitUntil: "load" })
  return { context, page, requests, problems }
}

const globe = (page) => page.locator("[data-job-globe]")
const running = (page) => page.locator('[data-job-globe="running"]').waitFor()
/** A picture of the middle of the globe: the corners hold the tooltip and the focus outline. */
async function middleOf(page) {
  const box = await page.locator("[data-job-globe] canvas").boundingBox()
  const clip = { x: box.x + box.width * 0.3, y: box.y + box.height * 0.3, width: box.width * 0.4, height: box.height * 0.4 }
  return (await page.screenshot({ clip })).toString("base64")
}
/** Moves the mouse like a visitor would, until the page is ready to notice. */
const wake = (page) => page.waitForFunction(() => { window.dispatchEvent(new Event("pointermove")); return document.querySelector("[data-job-globe]").dataset.jobGlobe !== "still" })
const topPlaces = (page) => page.getByRole("navigation", { name: "Places with the most jobs" })
const shoot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }) }

async function start(page) {
  await page.getByRole("button", { name: "Explore the jobs map" }).click()
  await running(page)
  await topPlaces(page).getByText("4,328").or(topPlaces(page).getByText("1,479")).first().waitFor()
}

async function assertFitsWidth(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(overflow <= 0, `The page is ${overflow}px too wide`)
}

/** Clicks the middle of the globe, where India's view puts central India, then looks around it for a dot. */
async function clickADot(page) {
  const box = await page.locator("[data-job-globe] canvas").boundingBox()
  for (let ring = 0; ring <= 8; ring++) {
    for (let turn = 0; turn < 12; turn++) {
      const angle = (turn / 12) * 2 * Math.PI
      const reach = (ring / 20) * box.width
      await page.mouse.move(box.x + box.width / 2 + Math.cos(angle) * reach, box.y + box.height / 2 + Math.sin(angle) * reach)
      if ((await page.locator("[data-job-globe] canvas").evaluate((c) => c.style.cursor)) !== "pointer") continue
      await page.mouse.down()
      await page.mouse.up()
      return
    }
  }
  assert.fail("No dot found on the globe")
}

const checks = {
  async desktop(browser) {
    const { context, page, requests, problems } = await open(browser, DESKTOP)
    await page.waitForTimeout(1500)
    assert.deepEqual(requests.filter(isGlobeDownload), [], "Nothing may load before a person interacts")
    await shoot(page, "desktop-still")
    await wake(page)
    await running(page)
    await topPlaces(page).getByText("San Francisco").waitFor()
    await page.waitForTimeout(700)
    await shoot(page, "desktop-world")
    await page.getByRole("button", { name: "India", exact: true }).click()
    await topPlaces(page).getByText("1,479").waitFor()
    assert.equal(await topPlaces(page).getByText("San Francisco").count(), 0, "India lists only Indian cities")
    await page.waitForTimeout(1600)
    await clickADot(page)
    await page.locator("[data-place-card]").waitFor()
    await shoot(page, "desktop-india-card")
    const link = page.locator("[data-place-card] a").first()
    assert.match(await link.getAttribute("href"), /^\/private-jobs\?country=IN&city=/)
    await page.getByRole("button", { name: "Close", exact: true }).click()
    await page.getByRole("button", { name: "Government", exact: true }).click()
    await topPlaces(page).getByText("Rajasthan").waitFor()
    await topPlaces(page).getByText("Central jobs, open to all").waitFor()
    await page.waitForTimeout(1200)
    await shoot(page, "desktop-government")
    assert.equal(requests.filter((url) => url.includes("/api/jobs/map")).length, 1, "The counts load once")
    assert.deepEqual(problems, [])
    await context.close()
  },

  async phone(browser) {
    const { context, page, requests, problems } = await open(browser, PHONE)
    await page.mouse.move(100, 200)
    await page.evaluate(() => window.scrollTo(0, 300))
    await page.waitForTimeout(1500)
    assert.deepEqual(requests.filter(isGlobeDownload), [], "Phones load the globe only when asked")
    await shoot(page, "phone-still")
    await start(page)
    await assertFitsWidth(page)
    const spilling = await page.locator('[data-tour="quicklinks"] a').evaluateAll((tiles) => tiles.filter((tile) => tile.scrollWidth > tile.clientWidth).map((tile) => tile.textContent))
    assert.deepEqual(spilling, [], "Category names must fit their boxes")
    await page.waitForTimeout(500)
    await shoot(page, "phone-running")
    assert.equal(await page.locator("[data-job-globe] canvas").evaluate((c) => getComputedStyle(c).touchAction), "pan-y", "Swiping up must scroll the page")
    assert.ok(!requests.some((url) => url.includes("earth-4k")), "The big picture must not load unasked")
    assert.deepEqual(problems, [])
    await context.close()
  },

  async keyboard(browser) {
    const { context, page } = await open(browser, DESKTOP, { reducedMotion: "reduce", theme: "dark" })
    await page.getByRole("button", { name: "Explore the jobs map" }).focus()
    await page.keyboard.press("Enter")
    await running(page)
    assert.equal(await page.getByRole("button", { name: /Pause turning|Turn the globe/ }).count(), 0, "Nothing turns with reduced motion")
    await page.getByRole("button", { name: "Zoom in" }).focus()
    await page.keyboard.press("Enter")
    await topPlaces(page).getByText("San Francisco").waitFor()
    await shoot(page, "desktop-dark")
    const link = topPlaces(page).getByRole("link").first()
    await link.focus()
    await page.keyboard.press("Enter")
    await page.waitForURL(/\/private-jobs\?country=US&city=San(\+|%20)Francisco/)
    await context.close()
  },

  async search(browser) {
    const { context, page } = await open(browser, PHONE)
    await page.route("**/api/search?**", (route) => route.fulfill({ json: { success: true, data: {} } }))
    const reply = page.waitForResponse("**/api/search?**")
    await page.getByRole("combobox").first().fill("railway")
    await reply
    await page.getByText("Searching...").waitFor({ state: "detached" })
    const suggestion = page.getByText("No quick matches").first()
    await suggestion.waitFor()
    const isOnTop = await suggestion.evaluate((el) => { const b = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)) })
    assert.ok(isOnTop, "Suggestions must sit above the globe")
    await context.close()
  },

  /** Space and Shift + Space zoom only while the globe is pointed at or selected. */
  async spaceBar(browser) {
    const { context, page } = await open(browser, DESKTOP, { reducedMotion: "reduce" })
    await page.getByRole("button", { name: "Decline" }).click()
    await wake(page)
    await running(page)
    await topPlaces(page).getByText("4,328").waitFor()
    const canvas = page.locator("[data-job-globe] canvas")
    const picture = () => middleOf(page)
    const scrolled = () => page.evaluate(() => window.scrollY)
    const press = async (keys) => { await page.keyboard.press(keys); await page.waitForTimeout(400) }
    const world = await picture()
    await canvas.hover({ position: { x: 100, y: 60 } })
    await press("Space")
    assert.notEqual(await picture(), world, "Space zooms in")
    await press("Shift+Space")
    assert.equal(await picture(), world, "Shift + Space zooms back out")
    await page.mouse.move(5, 5)
    await canvas.focus()
    await press("Space")
    assert.notEqual(await picture(), world, "A selected globe takes the key")
    assert.equal(await scrolled(), 0, "The page must not scroll while zooming")
    const search = page.locator("#main-content, main").getByRole("combobox").first()
    await search.click()
    await canvas.hover({ position: { x: 100, y: 60 } })
    const before = await picture()
    await search.pressSequentially("bank po")
    assert.equal(await search.inputValue(), "bank po", "Spaces still go into the search box")
    assert.equal(await picture(), before, "Typing does not zoom the globe")
    await page.evaluate(() => document.activeElement.blur())
    await page.mouse.move(5, 5)
    await press("Space")
    assert.ok((await scrolled()) > 0, "Away from the globe, Space scrolls the page")
    await context.close()
  },

  /** Two fingers on a trackpad: pinch and scroll zoom, but never trap the page. */
  async trackpad(browser) {
    const { context, page, problems } = await open(browser, DESKTOP, { reducedMotion: "reduce" })
    await page.getByRole("button", { name: "Decline" }).click()
    await wake(page)
    await running(page)
    await topPlaces(page).getByText("4,328").waitFor()
    const canvas = page.locator("[data-job-globe] canvas")
    const scrolled = () => page.evaluate(() => window.scrollY)
    const session = await context.newCDPSession(page)
    // One movement of the fingers: an event every 16 ms, however slowly this computer handles them.
    const wheel = async (deltaY, { times = 1, modifiers = 0 } = {}) => {
      const box = await canvas.boundingBox()
      const start = Date.now() / 1000
      for (let i = 0; i < times; i++) await session.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: box.x + box.width / 2, y: box.y + box.height / 2, deltaX: 0, deltaY, modifiers, timestamp: start + i * 0.016 })
      await page.waitForTimeout(500)
    }
    await canvas.hover()
    const world = await middleOf(page)
    await wheel(-60, { times: 5 })
    const closer = await middleOf(page)
    assert.notEqual(closer, world, "Scrolling up with two fingers zooms in")
    await wheel(40)
    assert.notEqual(await middleOf(page), closer, "Scrolling down zooms out")
    assert.equal(await scrolled(), 0, "The page stays still while zooming")
    const beforePinch = await middleOf(page)
    await wheel(-20, { times: 4, modifiers: CONTROL_KEY })
    assert.notEqual(await middleOf(page), beforePinch, "Pinching zooms in")
    await wheel(80, { times: 25 })
    assert.equal(await scrolled(), 0, "One long movement does not jump from the globe to the page")
    await wheel(200, { times: 2 })
    assert.ok((await scrolled()) > 0, "Fully zoomed out, scrolling down moves the page")
    assert.deepEqual(problems, [])
    await context.close()
  },

  /** Two fingers on a phone screen. */
  async pinch(browser) {
    const { context, page, problems } = await open(browser, PHONE, { reducedMotion: "reduce" })
    await page.getByRole("button", { name: "Decline" }).click()
    await start(page)
    const canvas = page.locator("[data-job-globe] canvas")
    await canvas.evaluate((c) => c.scrollIntoView({ block: "center" }))
    await page.waitForTimeout(400)
    const box = await canvas.boundingBox()
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    const session = await context.newCDPSession(page)
    const fingers = (type, apart) => session.send("Input.dispatchTouchEvent", { type, touchPoints: apart === null ? [] : [{ x: x - apart, y, id: 1 }, { x: x + apart, y, id: 2 }] })
    const pinch = async (from, to) => {
      await fingers("touchStart", from)
      for (let i = 1; i <= 8; i++) await fingers("touchMove", from + ((to - from) * i) / 8)
      await fingers("touchEnd", null)
      await page.waitForTimeout(500)
    }
    const top = await page.evaluate(() => window.scrollY)
    const world = await middleOf(page)
    await pinch(20, 90)
    const closer = await middleOf(page)
    assert.notEqual(closer, world, "Spreading two fingers zooms in")
    await shoot(page, "phone-pinched")
    await pinch(90, 30)
    assert.notEqual(await middleOf(page), closer, "Closing them zooms out")
    assert.equal(await page.evaluate(() => window.scrollY), top, "The page stays still")
    assert.equal(await page.evaluate(() => window.visualViewport.scale), 1, "The page itself must not zoom")
    assert.deepEqual(problems, [])
    await context.close()
  },

  async failures(browser) {
    const { context, page } = await open(browser, DESKTOP, { mapReply: (route) => route.fulfill({ status: 500, json: { success: false } }) })
    await wake(page)
    await page.getByText("We couldn't load the job counts").waitFor()
    await page.unroute("**/api/jobs/map")
    await page.route("**/api/jobs/map", (route) => route.fulfill({ json: { success: true, data: SAMPLE } }))
    await page.getByRole("button", { name: "Try again" }).click()
    await topPlaces(page).getByText("4,328").waitFor()
    await context.close()
  },

  /** On a slow connection the still picture stays until the Earth can be drawn, also when scrolled away. */
  async slowPicture(browser) {
    const { context, page } = await open(browser, DESKTOP)
    let release
    const held = new Promise((resolve) => { release = resolve })
    await page.route("**/globe/earth-2k*", async (route) => { await held; await route.continue() })
    const brightness = async () => {
      const box = await globe(page).locator("img").boundingBox()
      const sea = { x: box.x + box.width * 0.42, y: box.y + box.height * 0.72, width: 40, height: 40 }
      const { channels } = await sharp(await page.screenshot({ clip: sea })).stats()
      return channels.slice(0, 3).reduce((sum, channel) => sum + channel.mean, 0) / 3
    }
    await wake(page)
    await page.locator("[data-job-globe] canvas").waitFor()
    await page.waitForTimeout(500)
    assert.ok((await brightness()) < 110, "A blank globe covers the still picture")
    await page.evaluate(() => window.scrollTo(0, 2500))
    release()
    await running(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(600)
    assert.ok((await brightness()) < 110, "The globe is blank after scrolling back")
    await context.close()
  },

  async no3d() {
    const browser = await chromium.launch({ args: ["--disable-gpu", "--disable-3d-apis"] })
    const { context, page } = await open(browser, DESKTOP)
    await wake(page)
    await page.locator('[data-job-globe="unavailable"]').waitFor()
    await topPlaces(page).getByText("4,328").waitFor()
    assert.equal(await globe(page).locator("canvas").count(), 0)
    await context.close()
    await browser.close()
  },

  /** Every dot's number equals the number of jobs in the list it opens. */
  async counts() {
    const read = async (path) => (await fetch(`${origin}${path}`)).json()
    const { data } = await read("/api/jobs/map")
    const rows = [
      ...data.cities.map(([country, city, , , count]) => [`/api/private-jobs?${new URLSearchParams({ country, city })}`, count]),
      ...data.states.map(([, state, , , count]) => [`/api/jobs?level=state&state=${state}&status=ACTIVE`, count]),
      ...data.districts.map(([, district, , state, , , count]) => [`/api/jobs?level=district&state=${state}&district=${district}&status=ACTIVE`, count]),
    ]
    assert.ok(rows.length > 0, "The database has no jobs with a place to compare")
    for (const [path, count] of rows) assert.equal((await read(`${path}&limit=1&page=1`)).pagination.total, count, path)
    console.log(`  ${rows.length} places compared`)
  },
}

const only = process.env.GLOBE_TEST_ONLY?.split(",")
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] })
const failures = []
for (const [name, check] of Object.entries(checks)) {
  if (only && !only.includes(name)) continue
  try {
    await check(browser)
    console.log(`ok   ${name}`)
  } catch (error) {
    failures.push(name)
    console.error(`FAIL ${name}\n${error.stack}`)
  }
}
await browser.close()
if (failures.length) process.exitCode = 1
