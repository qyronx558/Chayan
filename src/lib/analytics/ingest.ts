import { aiEngineFor, classifyVisitSource } from "@/lib/seo/referrers"
import { bucketFor, isVitalMetric, templateOf } from "./vitals-buckets"

export const MAX_VIEWS_PER_BATCH = 50
export const MAX_VITALS_PER_BATCH = 30
const MAX_METRICS_PER_PAGE = 10
const MAX_PATH_LENGTH = 300
const MAX_TIME_ON_PAGE_SEC = 3600
const MAX_VITAL_VALUE = 3_600_000
const SAFE_PATH = /^\/[\w\-./~%@:+,]*$/
const SAFE_ENTITY_ID = /^[\w-]{1,64}$/
const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

export const TRACKED_ENTITY_TYPES = [
  "JOB",
  "PRIVATE_JOB",
  "RESULT",
  "ADMIT_CARD",
  "ANSWER_KEY",
  "SYLLABUS",
  "ADMISSION",
  "BLOG",
] as const
export type TrackedEntityType = (typeof TRACKED_ENTITY_TYPES)[number]

export type Device = "mobile" | "tablet" | "desktop"

export interface PageView {
  path: string
  entityType: TrackedEntityType | null
  entityId: string | null
  referrer: string | null
  utmSource: string | null
  newSession: boolean
}

export interface VitalSample {
  path: string
  metric: string
  value: number
}

export interface TrackBatch {
  views: PageView[]
  vitals: VitalSample[]
}

export interface CounterRow {
  path: string
  source: string
  aiEngine: string
  entityType: string
  entityId: string
  views: number
  sessions: number
}

export interface VitalBucketRow {
  template: string
  metric: string
  bucket: number
  samples: number
}

export interface DayTotals {
  views: number
  visitors: number
  botViews: number
  mobileViews: number
  tabletViews: number
  desktopViews: number
  timeOnPageSec: number
  timeOnPageCount: number
}

export interface BatchCounters {
  hour: Date
  date: Date
  rows: CounterRow[]
  vitalBuckets: VitalBucketRow[]
  entityViews: Map<TrackedEntityType, Map<string, number>>
  totals: DayTotals
}

export interface BatchContext {
  isHuman: boolean
  device: Device
  siteHost: string
  now: Date
}

export function parseTrackBatch(raw: unknown): TrackBatch {
  if (!isRecord(raw)) return { views: [], vitals: [] }
  const isBatch = Array.isArray(raw.views) || Array.isArray(raw.vitals)
  const rawViews = isBatch ? arrayOf(raw.views) : [raw]
  return {
    views: rawViews.slice(0, MAX_VIEWS_PER_BATCH).flatMap((view) => parseView(view)),
    vitals: arrayOf(raw.vitals).slice(0, MAX_VITALS_PER_BATCH).flatMap((page) => parseVitals(page)),
  }
}

export function countBatch(batch: TrackBatch, context: BatchContext): BatchCounters {
  const totals = emptyTotals()
  const counters: BatchCounters = {
    hour: new Date(Math.floor(context.now.getTime() / HOUR_MS) * HOUR_MS),
    date: new Date(Math.floor(context.now.getTime() / DAY_MS) * DAY_MS),
    rows: [],
    vitalBuckets: [],
    entityViews: new Map(),
    totals,
  }
  if (!context.isHuman) {
    totals.botViews = batch.views.length
    return counters
  }
  counters.rows = countViews(batch.views, context.siteHost)
  counters.entityViews = countEntityViews(batch.views)
  counters.vitalBuckets = countVitals(batch.vitals)
  addViewTotals(totals, batch.views, context.device)
  addTimeOnPage(totals, batch.vitals)
  return counters
}

function parseView(raw: unknown): PageView[] {
  if (!isRecord(raw)) return []
  const path = cleanPath(raw.path)
  if (!path) return []
  const entityType = TRACKED_ENTITY_TYPES.find((type) => type === raw.entityType) ?? null
  const entityId = entityType && typeof raw.entityId === "string" && SAFE_ENTITY_ID.test(raw.entityId) ? raw.entityId : null
  return [
    {
      path,
      entityType: entityId ? entityType : null,
      entityId,
      referrer: shortText(raw.referrer, 500),
      utmSource: shortText(raw.utmSource, 120),
      newSession: raw.newSession === true,
    },
  ]
}

function parseVitals(raw: unknown): VitalSample[] {
  if (!isRecord(raw)) return []
  const path = cleanPath(raw.path) ?? "/"
  return arrayOf(raw.metrics)
    .slice(0, MAX_METRICS_PER_PAGE)
    .flatMap((metric) => {
      if (!isRecord(metric) || typeof metric.metric !== "string") return []
      if (typeof metric.value !== "number" || !Number.isFinite(metric.value)) return []
      if (metric.metric !== "time-on-page" && !isVitalMetric(metric.metric)) return []
      return [{ path, metric: metric.metric, value: Math.min(MAX_VITAL_VALUE, Math.max(0, metric.value)) }]
    })
}

function countViews(views: PageView[], siteHost: string): CounterRow[] {
  const byKey = new Map<string, CounterRow>()
  for (const view of views) {
    const row: CounterRow = {
      path: view.path,
      source: classifyVisitSource(view.referrer, view.utmSource, siteHost),
      aiEngine: aiEngineFor(view.referrer, view.utmSource) ?? "",
      entityType: view.entityType ?? "",
      entityId: view.entityId ?? "",
      views: 0,
      sessions: 0,
    }
    const key = counterKey(row)
    const counted = byKey.get(key) ?? row
    counted.views += 1
    if (view.newSession) counted.sessions += 1
    byKey.set(key, counted)
  }
  return sortedByKey(byKey)
}

function countEntityViews(views: PageView[]): Map<TrackedEntityType, Map<string, number>> {
  const byType = new Map<TrackedEntityType, Map<string, number>>()
  for (const view of views) {
    if (!view.entityType || !view.entityId) continue
    const ids = byType.get(view.entityType) ?? new Map<string, number>()
    ids.set(view.entityId, (ids.get(view.entityId) ?? 0) + 1)
    byType.set(view.entityType, ids)
  }
  return byType
}

function countVitals(vitals: VitalSample[]): VitalBucketRow[] {
  const byKey = new Map<string, VitalBucketRow>()
  for (const sample of vitals) {
    if (!isVitalMetric(sample.metric)) continue
    const row = { template: templateOf(sample.path), metric: sample.metric, bucket: bucketFor(sample.metric, sample.value), samples: 0 }
    const key = `${row.template}\u0000${row.metric}\u0000${row.bucket}`
    const counted = byKey.get(key) ?? row
    counted.samples += 1
    byKey.set(key, counted)
  }
  return sortedByKey(byKey)
}

function addViewTotals(totals: DayTotals, views: PageView[], device: Device): void {
  totals.views = views.length
  totals.visitors = views.filter((view) => view.newSession).length
  if (device === "mobile") totals.mobileViews = views.length
  else if (device === "tablet") totals.tabletViews = views.length
  else totals.desktopViews = views.length
}

function addTimeOnPage(totals: DayTotals, vitals: VitalSample[]): void {
  for (const sample of vitals) {
    if (sample.metric !== "time-on-page") continue
    totals.timeOnPageSec += Math.round(Math.min(MAX_TIME_ON_PAGE_SEC, sample.value))
    totals.timeOnPageCount += 1
  }
}

export function compareKeys(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

function sortedByKey<T>(byKey: Map<string, T>): T[] {
  return [...byKey.entries()].sort(([a], [b]) => compareKeys(a, b)).map(([, row]) => row)
}

function counterKey(row: CounterRow): string {
  return [row.path, row.source, row.aiEngine, row.entityType, row.entityId].join("\u0000")
}

function emptyTotals(): DayTotals {
  return {
    views: 0,
    visitors: 0,
    botViews: 0,
    mobileViews: 0,
    tabletViews: 0,
    desktopViews: 0,
    timeOnPageSec: 0,
    timeOnPageCount: 0,
  }
}

function cleanPath(value: unknown): string | null {
  if (typeof value !== "string") return null
  const path = value.split(/[?#]/)[0]
  if (path.length > MAX_PATH_LENGTH || !SAFE_PATH.test(path)) return null
  return path.length > 1 ? path.replace(/\/+$/, "") : path
}

function shortText(value: unknown, maxLength: number): string | null {
  return typeof value === "string" && value.length > 0 ? value.slice(0, maxLength) : null
}

function arrayOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
