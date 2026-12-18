import assert from "node:assert/strict"
import { chromium } from "playwright"

const origin = process.env.ADS_TEST_ORIGIN || "http://127.0.0.1:3117"
const jobSlug = process.env.ADS_TEST_JOB_SLUG
const resultSlug = process.env.ADS_TEST_RESULT_SLUG
const AD_SCRIPT = 'script[src*="adsbygoogle"]'

const DESKTOP_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

async function openPage(browser, path, { consent, userAgent } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...(userAgent ? { userAgent } : {}) })
  if (consent) await context.addInitScript((value) => localStorage.setItem("ChayanJobs-cookie-consent", value), consent)
  const page = await context.newPage()
  const beacons = []
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === "/api/track/view") beacons.push(route.request().postDataJSON())
    return route.continue()
  })
  const response = await page.goto(`${origin}${path}`, { waitUntil: "networkidle" })
  return { page, context, response, beacons }
}

async function hasAdScript(browser, path) {
  const { page, context } = await openPage(browser, path, { consent: "accepted" })
  await page.waitForTimeout(500)
  const present = (await page.locator(AD_SCRIPT).count()) > 0
  await context.close()
  return present
}

async function checkAdPlacement(browser) {
  assert.equal(await hasAdScript(browser, "/jobs"), true, "ads load on the jobs listing")
  assert.equal(await hasAdScript(browser, `/apply/${jobSlug}`), true, "ads load on a job page")
  const blocked = ["/browse", `/apply/${jobSlug}/start`, `/result/${resultSlug}/view`, "/this-page-does-not-exist", "/login"]
  for (const path of blocked) assert.equal(await hasAdScript(browser, path), false, `no ads on ${path}`)
}

async function checkConsentDefaults(browser) {
  const { page, context } = await openPage(browser, "/jobs")
  const defaults = await page.evaluate(() => window.dataLayer.filter((entry) => entry[0] === "consent" && entry[1] === "default").map((entry) => entry[2]))
  assert.ok(defaults.some((d) => d.ad_storage === "denied" && Array.isArray(d.region) && d.region.includes("DE")), "EEA defaults to denied")
  assert.ok(defaults.some((d) => d.ad_storage === "granted" && !d.region), "other regions default to granted")
  await context.close()
}

async function checkDecline(browser) {
  const { page, context } = await openPage(browser, "/jobs")
  await page.getByRole("button", { name: "Decline", exact: true }).click()
  const state = await page.evaluate(() => ({
    stored: localStorage.getItem("ChayanJobs-cookie-consent"),
    update: window.dataLayer.filter((entry) => entry[0] === "consent" && entry[1] === "update").at(-1)?.[2],
    npa: window.adsbygoogle?.requestNonPersonalizedAds,
  }))
  assert.equal(state.stored, "declined")
  assert.equal(state.update?.ad_storage, undefined, "non-personalised ads keep their frequency-capping cookies")
  assert.equal(state.update?.ad_personalization, "denied")
  assert.equal(state.update?.ad_user_data, "denied")
  assert.equal(state.update?.analytics_storage, "denied")
  assert.equal(state.npa, 1, "ads switch to non-personalised")
  await context.close()
}

async function checkViewBeacon(browser) {
  const { page, context, beacons } = await openPage(browser, `/apply/${jobSlug}`, { consent: "accepted", userAgent: DESKTOP_CHROME })
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true })
    document.dispatchEvent(new Event("visibilitychange"))
  })
  await page.waitForTimeout(1000)
  assert.ok(beacons.length > 0, "a view beacon is sent when the tab is hidden")
  const views = beacons.flatMap((body) => body.views ?? [body])
  assert.ok(views.some((v) => v.path === `/apply/${jobSlug}` && v.entityType === "JOB" && v.newSession === true), "the beacon names the job")
  await context.close()
  return views.length
}

async function main() {
  assert.ok(jobSlug && resultSlug, "set ADS_TEST_JOB_SLUG and ADS_TEST_RESULT_SLUG")
  const browser = await chromium.launch({ headless: true })
  try {
    await checkAdPlacement(browser)
    await checkConsentDefaults(browser)
    await checkDecline(browser)
    const sent = await checkViewBeacon(browser)
    console.log(`ads/consent/beacon checks passed (${sent} view(s) in beacon)`)
  } finally {
    await browser.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
