import { DEVICES, maxWidthOf, PAGE_TYPE_IDS, PAGE_TYPES, pageTypeOf, type Device, type PageType, type Position } from "./catalog"

export interface BannerUnit {
  id: string
  name: string
  type: "banner"
  key: string
  src: string
  width: number
  height: number
}

export interface NativeUnit {
  id: string
  name: string
  type: "native"
  key: string
  src: string
}

export type AdUnit = BannerUnit | NativeUnit

/** A unit id for each device, or OFF. */
export const OFF = "off"
export type Placement = Record<Device, string>
export type PagePlacements = Partial<Record<Position, Placement>>

export type ListFrequency = "fewer" | "normal" | "more"

export interface AdsSettings {
  enabled: boolean
  socialBar: boolean
  listFrequency: ListFrequency
  units: AdUnit[]
  placements: Record<PageType, PagePlacements>
}

const SCRIPT_HOST = "https://bauval.org"
export const SOCIAL_BAR_SCRIPT_URL = `${SCRIPT_HOST}/14/419329b6fc13318bffeb6b3165923431`

function banner(id: string, key: string, width: number, height: number): BannerUnit {
  return { id, name: `Banner ${width}x${height}`, type: "banner", key, src: `${SCRIPT_HOST}/22/${key}`, width, height }
}

const NATIVE_KEY = "65d40857743810d1eaeb1a9afb472121"

const DEFAULT_UNITS: AdUnit[] = [
  banner("leaderboard", "e18882288b9c8520f7e4475782a593b2", 728, 90),
  banner("rectangle", "0df385f26f83dae089d3a7446a53ea39", 300, 250),
  banner("mobile", "e4593afa494f859bf56ed359dd27015c", 320, 50),
  { id: "native", name: "Native banner", type: "native", key: NATIVE_KEY, src: `${SCRIPT_HOST}/21/${NATIVE_KEY}` },
]

const STRIP: Placement = { wide: "leaderboard", laptop: "leaderboard", phone: "mobile" }

const DEFAULT_PLACEMENT: Record<Position, Placement> = {
  rows: STRIP,
  homeUpper: STRIP,
  homeLower: STRIP,
  sections: STRIP,
  footer: STRIP,
  content: { wide: "rectangle", laptop: "rectangle", phone: "rectangle" },
  side: { wide: OFF, laptop: "rectangle", phone: OFF },
  gutter: { wide: "native", laptop: OFF, phone: OFF },
  end: { wide: OFF, laptop: "native", phone: "native" },
}

export function defaultPlacements(page: PageType): PagePlacements {
  return Object.fromEntries(PAGE_TYPES[page].positions.map((position) => [position, { ...DEFAULT_PLACEMENT[position] }]))
}

/** Used until a super admin saves the Ads manager for the first time. */
export const DEFAULT_ADS_SETTINGS: AdsSettings = {
  enabled: true,
  socialBar: false,
  listFrequency: "normal",
  units: DEFAULT_UNITS,
  placements: Object.fromEntries(PAGE_TYPE_IDS.map((page) => [page, defaultPlacements(page)])) as Record<PageType, PagePlacements>,
}

/** Positions added to the site later start from their default; choices that no longer exist become "off". */
export function completePlacements(
  saved: Partial<Record<string, Partial<Record<string, Partial<Placement>>>>>,
  units: AdUnit[]
): Record<PageType, PagePlacements> {
  const known = new Set(units.map((unit) => unit.id))
  const complete = (page: PageType, position: Position): Placement => {
    const source = saved[page]?.[position] ?? DEFAULT_PLACEMENT[position]
    const choice = (device: Device) => {
      const id = source[device] ?? OFF
      return known.has(id) && maxWidthOf(position, device) !== null ? id : OFF
    }
    return { wide: choice("wide"), laptop: choice("laptop"), phone: choice("phone") }
  }
  return Object.fromEntries(
    PAGE_TYPE_IDS.map((page) => [page, Object.fromEntries(PAGE_TYPES[page].positions.map((position) => [position, complete(page, position)]))])
  ) as Record<PageType, PagePlacements>
}

/** What to show at a position of the current page, or null when every device is off. */
export function placementFor(settings: AdsSettings, pathname: string, position: Position): Placement | null {
  const placement = settings.enabled ? settings.placements[pageTypeOf(pathname)][position] : undefined
  return placement && DEVICES.some(({ id }) => placement[id] !== OFF) ? placement : null
}

export function findUnit(settings: AdsSettings, id: string): AdUnit | null {
  return settings.units.find((unit) => unit.id === id) ?? null
}

/** The chosen unit, or for a banner that is too wide, the widest other banner that fits and is no taller. */
export function fitUnit(unit: AdUnit, availableWidth: number, units: AdUnit[]): AdUnit | null {
  if (unit.type === "native" || unit.width <= availableWidth) return unit
  const smaller = units.filter((u): u is BannerUnit => u.type === "banner" && u.width <= availableWidth && u.height <= unit.height)
  return smaller.sort((a, b) => b.width - a.width)[0] ?? null
}

export interface NativeConflict {
  page: PageType
  device: Device
  unit: string
}

/** Adsterra fills a native unit only once per page, so the same one must not be used twice on a device. */
export function nativeConflicts({ units, placements }: Pick<AdsSettings, "units" | "placements">): NativeConflict[] {
  const conflicts: NativeConflict[] = []
  for (const page of PAGE_TYPE_IDS) {
    const positions = Object.values(placements[page])
    for (const { id: device } of DEVICES) {
      for (const unit of units) {
        const uses = positions.filter((placement) => placement[device] === unit.id).length
        const repeats = placements[page].rows?.[device] === unit.id
        if (unit.type === "native" && (uses > 1 || repeats)) conflicts.push({ page, device, unit: unit.name })
      }
    }
  }
  return conflicts
}
