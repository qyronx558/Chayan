import { RESERVED_SLUGS } from "@/lib/quickx/brand"

/** Where ads can appear. Page templates hold the positions; the Ads manager decides what fills them. */

export const DEVICES = [
  { id: "wide", label: "Large screen", hint: "1520px and wider" },
  { id: "laptop", label: "Laptop", hint: "1024 to 1519px" },
  { id: "phone", label: "Phone and tablet", hint: "Below 1024px" },
] as const

export type Device = (typeof DEVICES)[number]["id"]

export const WIDE_MIN_WIDTH = 1520
const LAPTOP_MIN_WIDTH = 1024

export function deviceFor(viewportWidth: number): Device {
  if (viewportWidth >= WIDE_MIN_WIDTH) return "wide"
  return viewportWidth >= LAPTOP_MIN_WIDTH ? "laptop" : "phone"
}

interface PositionInfo {
  label: string
  hint: string
  /** Widest banner that fits, per device. A device that is missing has no such position. */
  maxWidth: Partial<Record<Device, number>>
}

const FULL_WIDTH = { wide: 728, laptop: 728, phone: 320 }

export const POSITIONS = {
  rows: { label: "Between list items", hint: "Repeats as the visitor scrolls the list", maxWidth: FULL_WIDTH },
  homeUpper: { label: "After latest jobs", hint: "Between two home page sections", maxWidth: FULL_WIDTH },
  homeLower: { label: "Before guides", hint: "Lower on the home page", maxWidth: FULL_WIDTH },
  sections: { label: "Between topics", hint: "Halfway down the front page", maxWidth: FULL_WIDTH },
  content: { label: "Inside the content", hint: "Between two sections of the details or article", maxWidth: FULL_WIDTH },
  side: { label: "In the side column", hint: "Below the source or trust check card", maxWidth: { wide: 320, laptop: 320 } },
  gutter: { label: "Right of the cards", hint: "Vertical ad in the empty space, stays in view", maxWidth: { wide: 300 } },
  end: { label: "After the content", hint: "Before comments or related items", maxWidth: FULL_WIDTH },
  footer: { label: "Above the footer", hint: "Last thing before the footer", maxWidth: FULL_WIDTH },
} as const satisfies Record<string, PositionInfo>

export type Position = keyof typeof POSITIONS

export function maxWidthOf(position: Position, device: Device): number | null {
  const info: PositionInfo = POSITIONS[position]
  return info.maxWidth[device] ?? null
}

const HOME: Position[] = ["homeUpper", "homeLower", "footer"]
const LIST: Position[] = ["rows", "footer"]
const DETAIL: Position[] = ["content", "side", "gutter", "end", "footer"]

/** QuickX articles have one column of text, so there is no side column for an ad. */
const QUICKX_ARTICLE: Position[] = ["content", "end", "footer"]

export const PAGE_TYPES = {
  home: { label: "Home page", group: "General", positions: HOME },
  other: { label: "All other pages", group: "General", positions: ["footer"] as Position[] },
  jobs: { label: "Government jobs list", group: "Lists", positions: LIST },
  "private-jobs": { label: "Private jobs list", group: "Lists", positions: LIST },
  results: { label: "Results list", group: "Lists", positions: LIST },
  "admit-cards": { label: "Admit cards list", group: "Lists", positions: LIST },
  "answer-keys": { label: "Answer keys list", group: "Lists", positions: LIST },
  admissions: { label: "Admissions list", group: "Lists", positions: LIST },
  syllabus: { label: "Syllabus list", group: "Lists", positions: LIST },
  search: { label: "Search", group: "Lists", positions: LIST },
  job: { label: "Government job", group: "Detail pages", positions: DETAIL },
  "private-job": { label: "Private job", group: "Detail pages", positions: DETAIL },
  result: { label: "Result", group: "Detail pages", positions: DETAIL },
  "admit-card": { label: "Admit card", group: "Detail pages", positions: DETAIL },
  "answer-key": { label: "Answer key", group: "Detail pages", positions: DETAIL },
  admission: { label: "Admission", group: "Detail pages", positions: DETAIL },
  "syllabus-item": { label: "Syllabus", group: "Detail pages", positions: DETAIL },
  "blog-home": { label: "QuickX front page", group: "QuickX", positions: ["sections", "footer"] as Position[] },
  blog: { label: "QuickX topics and lists", group: "QuickX", positions: LIST },
  "blog-post": { label: "QuickX article", group: "QuickX", positions: QUICKX_ARTICLE },
} as const satisfies Record<string, { label: string; group: string; positions: Position[] }>

export type PageType = keyof typeof PAGE_TYPES
export const PAGE_TYPE_IDS = Object.keys(PAGE_TYPES) as PageType[]
export const PAGE_GROUPS = ["General", "Lists", "Detail pages", "QuickX"] as const

const LIST_PAGES: Record<string, PageType> = {
  "": "home",
  jobs: "jobs",
  category: "jobs",
  results: "results",
  "admit-cards": "admit-cards",
  "answer-keys": "answer-keys",
  admissions: "admissions",
  search: "search",
}

const DETAIL_PAGES: Record<string, PageType> = {
  apply: "job",
  result: "result",
  "admit-card": "admit-card",
  "answer-key": "answer-key",
  admission: "admission",
}

/** Sections whose list and detail pages share a first path segment. */
const MIXED_SECTIONS: Record<string, { front?: PageType; list: PageType; detail: PageType; listSubpages: string[] }> = {
  "private-jobs": { list: "private-jobs", detail: "private-job", listSubpages: ["remote", "freshers", "walkins", "refer"] },
  syllabus: { list: "syllabus", detail: "syllabus-item", listSubpages: [] },
  blog: { front: "blog-home", list: "blog", detail: "blog-post", listSubpages: RESERVED_SLUGS },
}

export function pageTypeOf(pathname: string): PageType {
  const [section = "", sub] = pathname.split("/").filter(Boolean)
  const mixed = Object.hasOwn(MIXED_SECTIONS, section) ? MIXED_SECTIONS[section] : null
  if (mixed && !sub) return mixed.front ?? mixed.list
  if (mixed) return mixed.listSubpages.includes(sub) ? mixed.list : mixed.detail
  if (Object.hasOwn(LIST_PAGES, section)) return LIST_PAGES[section]
  return sub && Object.hasOwn(DETAIL_PAGES, section) ? DETAIL_PAGES[section] : "other"
}
