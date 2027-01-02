import { describe, expect, it } from "vitest"
import { deviceFor, pageTypeOf } from "@/lib/ads/catalog"
import { bannerFrameHtml, nativeFrameHtml } from "@/lib/ads/frames"
import { adsSettingsSchema } from "@/lib/ads/schema"
import { DEFAULT_ADS_SETTINGS, findUnit, fitUnit, nativeConflicts, OFF, placementFor, type AdsSettings, type BannerUnit, type NativeUnit } from "@/lib/ads/settings"

const draft = (): AdsSettings => structuredClone(DEFAULT_ADS_SETTINGS)
const unit = (id: string) => findUnit(DEFAULT_ADS_SETTINGS, id)!

describe("pageTypeOf", () => {
  it.each([
    ["/", "home"],
    ["/jobs", "jobs"],
    ["/category/railway", "jobs"],
    ["/apply/ssc-cgl", "job"],
    ["/private-jobs", "private-jobs"],
    ["/private-jobs/remote", "private-jobs"],
    ["/private-jobs/engineer", "private-job"],
    ["/results", "results"],
    ["/result/ssc", "result"],
    ["/blog", "blog-home"],
    ["/blog/tag/ssc", "blog"],
    ["/blog/topic/ai/tools", "blog"],
    ["/blog/latest/page/2", "blog"],
    ["/blog/my-post", "blog-post"],
    ["/syllabus/ssc", "syllabus-item"],
    ["/about", "other"],
    ["/constructor", "other"],
  ])("%s is %s", (path, type) => expect(pageTypeOf(path)).toBe(type))
})

it("picks the device from the window width", () => {
  expect([1520, 1519, 1024, 1023].map(deviceFor)).toEqual(["wide", "laptop", "laptop", "phone"])
})

describe("default settings", () => {
  it("are valid and have no repeated native ad", () => {
    expect(adsSettingsSchema.parse(draft())).toEqual(DEFAULT_ADS_SETTINGS)
    expect(nativeConflicts(draft())).toEqual([])
  })
})

it("keeps the blog choices that were saved before QuickX had its own pages", () => {
  const saved = { wide: OFF, laptop: "rectangle", phone: OFF }
  const strip = { wide: "leaderboard", laptop: "leaderboard", phone: "mobile" }
  const { placements } = adsSettingsSchema.parse({ ...draft(), placements: { blog: { rows: saved }, "blog-post": { content: saved, side: saved, gutter: saved } } })
  expect(placements.blog.rows).toEqual(saved)
  expect(placements["blog-home"].sections).toEqual(strip)
  expect(Object.keys(placements["blog-post"])).toEqual(["content", "end", "footer"])
  expect(placements["blog-post"].content).toEqual(saved)
})

describe("placementFor", () => {
  it("returns nothing when ads, the position or the page position is off", () => {
    expect(placementFor({ ...draft(), enabled: false }, "/jobs", "footer")).toBeNull()
    expect(placementFor(draft(), "/jobs", "gutter")).toBeNull()
    const settings = draft()
    settings.placements.jobs.footer = { wide: OFF, laptop: OFF, phone: OFF }
    expect(placementFor(settings, "/jobs", "footer")).toBeNull()
    expect(placementFor(settings, "/results", "footer")).not.toBeNull()
  })
})

describe("fitUnit", () => {
  const { units } = DEFAULT_ADS_SETTINGS
  it("keeps a unit that fits and swaps one that is too wide", () => {
    expect(fitUnit(unit("leaderboard"), 728, units)?.id).toBe("leaderboard")
    expect(fitUnit(unit("leaderboard"), 500, units)?.id).toBe("mobile")
    expect(fitUnit(unit("native"), 200, units)?.id).toBe("native")
    expect(fitUnit(unit("leaderboard"), 200, units)).toBeNull()
  })
})

describe("adsSettingsSchema", () => {
  it("turns off choices whose ad was removed or that have no space", () => {
    const settings = draft()
    settings.units = settings.units.filter(({ id }) => id !== "rectangle")
    settings.placements.job.gutter!.phone = "native"
    const { placements } = adsSettingsSchema.parse(settings)
    expect(placements.job.content).toEqual({ wide: OFF, laptop: OFF, phone: OFF })
    expect(placements.job.gutter!.phone).toBe(OFF)
  })

  it("fills in pages that were not saved yet", () => {
    const { blog: _blog, ...placements } = draft().placements
    expect(adsSettingsSchema.parse({ ...draft(), placements }).placements.blog).toEqual(DEFAULT_ADS_SETTINGS.placements.blog)
  })

  it("rejects a native ad used twice on one device, or repeated in a list", () => {
    const twice = draft()
    twice.placements.job.content!.phone = "native"
    expect(adsSettingsSchema.safeParse(twice).success).toBe(false)
    const inList = draft()
    inList.placements.jobs.rows!.phone = "native"
    expect(adsSettingsSchema.safeParse(inList).success).toBe(false)
  })

  it.each([
    { key: '"};alert(1)//' },
    { src: "http://bauval.org/22/abc" },
    { src: 'https://bauval.org/22/"></script><script>' },
  ])("rejects unsafe ad values %o", (bad) => {
    const settings = draft()
    Object.assign(settings.units[0], bad)
    expect(adsSettingsSchema.safeParse(settings).success).toBe(false)
  })
})

it("builds one frame document per ad", () => {
  const banner = unit("rectangle") as BannerUnit
  expect(bannerFrameHtml(banner)).toContain(`"key":"${banner.key}","format":"iframe","height":250,"width":300`)
  expect(bannerFrameHtml(banner)).toContain(`src="${banner.src}"`)
  const native = unit("native") as NativeUnit
  expect(nativeFrameHtml(native)).toContain(`<div id="container-${native.key}">`)
})
