// Needs a local server built or started with NEXT_PUBLIC_APP_ENV=production.
// Every outside request is blocked; the ad script is replaced by a coloured box.
import assert from "node:assert/strict"
import { chromium } from "playwright"

const origin = process.env.ADS_TEST_ORIGIN || "http://127.0.0.1:3117"
const shots = process.env.ADS_TEST_SHOTS
const contentPaths = (process.env.ADS_TEST_PATHS || "/,/jobs,/private-jobs,/results,/blog").split(",")
const widths = (process.env.ADS_TEST_WIDTHS || "1280,360").split(",").map(Number)
const FAKE_AD = `document.body.insertAdjacentHTML("beforeend", '<div id="fake" style="width:'+atOptions.width+'px;height:'+atOptions.height+'px;background:#cde;font:14px sans-serif">AD '+atOptions.width+'x'+atOptions.height+'</div>')`

const FAKE_NATIVE = `document.querySelector('[id^="container-"]').innerHTML='<div id="fake" style="height:180px;background:#cde">AD native</div>'`

async function visit(browser, path, { width = 1280, consent = "accepted", timezoneId = "Asia/Kolkata", change } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 640, timezoneId })
  if (consent) await context.addInitScript((value) => localStorage.setItem("ChayanJobs-cookie-consent", value), consent)
  const page = await context.newPage()
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === "bauval.org") return route.fulfill({ contentType: "application/javascript", body: url.pathname.startsWith("/21/") ? FAKE_NATIVE : FAKE_AD })
    return url.origin === origin || url.protocol === "data:" ? route.continue() : route.abort()
  })
  if (change) {
    await page.route("**/api/ads/settings", async (route) => {
      const response = await route.fetch()
      const settings = await response.json()
      change(settings)
      await route.fulfill({ json: settings })
    })
  }
  await page.goto(`${origin}${path}`, { waitUntil: "load", timeout: 60_000 })
  await page.waitForTimeout(1500)
  await page.evaluate(async () => {
    for (let y = 0; y < Math.min(document.body.scrollHeight, 9000); y += 500) {
      window.scrollTo(0, y)
      await new Promise((done) => setTimeout(done, 80))
    }
  })
  await page.waitForTimeout(500)
  const ads = []
  for (const frame of page.frames()) {
    const ad = frame === page.mainFrame() ? null : await frame.$("#fake").catch(() => null)
    if (ad) ads.push(await ad.textContent())
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  const robots = await page.locator('meta[name="robots"]').first().getAttribute("content", { timeout: 500 }).catch(() => null)
  return { page, context, ads, overflow, robots, errors }
}

const browser = await chromium.launch()
try {
  for (const width of widths) {
    for (const path of contentPaths) {
      const result = await visit(browser, path, { width })
      console.log(width, path, result.ads.join(" | ") || "no ads", `robots=${result.robots}`, `overflow=${result.overflow}`, result.errors.slice(0, 2))
      if (!/noindex/.test(result.robots ?? "")) assert.ok(result.ads.length > 0, `${path} shows ads at ${width}px`)
      else assert.equal(result.ads.length, 0, `${path} is noindex, so no ads`)
      assert.ok(result.overflow <= 0, `${path} does not scroll sideways at ${width}px`)
      if (shots) await result.page.screenshot({ path: `${shots}/${width}${path.replaceAll("/", "_")}.png`, fullPage: true })
      await result.context.close()
    }
  }

  const blocked = [["/login"], ["/no-such-page"], ["/jobs", { consent: "declined" }], ["/jobs", { consent: null, timezoneId: "Europe/Berlin" }]]
  for (const [path, options] of blocked) {
    const result = await visit(browser, path, options)
    assert.deepEqual(result.ads, [], `no ads on ${path} ${JSON.stringify(options ?? {})}`)
    await result.context.close()
  }

  const turnedOff = await visit(browser, "/jobs", { change: (settings) => (settings.enabled = false) })
  assert.deepEqual(turnedOff.ads, [], "no ads when the Ads manager turns them off")
  assert.equal(await turnedOff.page.locator("[data-ad-slot]").count(), 0, "no empty ad space either")
  await turnedOff.context.close()

  const changed = await visit(browser, "/jobs", {
    change: (settings) => Object.assign(settings.placements.jobs, { footer: { wide: "off", laptop: "rectangle", phone: "off" }, rows: { wide: "off", laptop: "off", phone: "off" } }),
  })
  assert.deepEqual(changed.ads, ["AD 300x250"], "the page follows the Ads manager")
  await changed.context.close()
  console.log("Adsterra UI checks passed")
} finally {
  await browser.close()
}
