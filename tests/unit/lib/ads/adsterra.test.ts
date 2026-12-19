import { afterEach, describe, expect, it, vi } from "vitest"
import { AD_UNITS, adFrameHtml, nativeFrameHtml, pickAdUnit } from "@/lib/ads/adsterra"

describe("pickAdUnit", () => {
  it.each([
    ["strip", 1200, AD_UNITS.leaderboard],
    ["strip", 728, AD_UNITS.leaderboard],
    ["strip", 727, AD_UNITS.mobileBanner],
    ["strip", 319, null],
    ["box", 800, AD_UNITS.leaderboard],
    ["box", 328, AD_UNITS.rectangle],
    ["box", 299, null],
  ] as const)("%s in %ipx", (format, width, expected) => {
    expect(pickAdUnit(format, width)).toEqual(expected)
  })
})

it("builds a frame holding only its own unit", () => {
  const html = adFrameHtml(AD_UNITS.rectangle)
  expect(html).toContain(`"key":"${AD_UNITS.rectangle.key}"`)
  expect(html).toContain(`/22/${AD_UNITS.rectangle.key}"`)
  expect(html).not.toContain(AD_UNITS.leaderboard.key)
})

describe("switches", () => {
  afterEach(() => vi.resetModules())

  async function load(env: Record<string, string>) {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
    vi.resetModules()
    return import("@/lib/ads/adsterra")
  }

  it("shows banners but no Social Bar on the live site by default", async () => {
    const config = await load({ NEXT_PUBLIC_APP_ENV: "production" })
    expect([config.ADSTERRA_ENABLED, config.SOCIAL_BAR_ENABLED]).toEqual([true, false])
  })

  it("turns everything off with one variable", async () => {
    const config = await load({ NEXT_PUBLIC_APP_ENV: "production", NEXT_PUBLIC_ADSTERRA_ENABLED: "false", NEXT_PUBLIC_ADSTERRA_SOCIAL_BAR: "true" })
    expect([config.ADSTERRA_ENABLED, config.SOCIAL_BAR_ENABLED]).toEqual([false, false])
  })

  it.each(["local", "dev"])("stays off on the %s site", async (env) => {
    expect((await load({ NEXT_PUBLIC_APP_ENV: env })).ADSTERRA_ENABLED).toBe(false)
  })
})

it("gives the native script the container it fills", () => {
  const html = nativeFrameHtml()
  const key = html.match(/\/21\/(\w+)"/)?.[1]
  expect(html).toContain(`id="container-${key}"`)
})
