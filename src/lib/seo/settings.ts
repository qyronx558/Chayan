import { randomBytes } from "node:crypto"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { defaultAiBots } from "./referrers"
import { SEO_ENTITY_TYPES, type SeoTemplates } from "./types"

export interface SeoSettingsView {
  templates: SeoTemplates
  aiBots: Record<string, boolean>
  llmsAuto: boolean
  llmsIntro: string | null
  indexNowEnabled: boolean
  indexNowKey: string | null
  qualityGateEnabled: boolean
  qualityGateMinScore: number
  viralThreshold: number
  competitors: string[]
  visibilityEnabled: boolean
  visibilityPerRun: number
  reportEnabled: boolean
  reportEmail: string | null
  privateJobLimit: number
  scheduleEnabled: boolean
  lastScanAt: Date | null
  lastScanResult: unknown
  lastPingAt: Date | null
  lastGscAt: Date | null
  gscSummary: unknown
  trends: unknown
  lastReportAt: Date | null
  updatedAt: Date | null
  /** False until the migration has run (table missing). */
  migrated: boolean
}

const DEFAULTS: Omit<SeoSettingsView, "migrated" | "updatedAt"> = {
  templates: {},
  aiBots: defaultAiBots(),
  llmsAuto: true,
  llmsIntro: null,
  indexNowEnabled: false,
  indexNowKey: null,
  qualityGateEnabled: false,
  qualityGateMinScore: 55,
  viralThreshold: 3,
  competitors: [],
  visibilityEnabled: false,
  visibilityPerRun: 5,
  reportEnabled: false,
  reportEmail: null,
  privateJobLimit: 1500,
  scheduleEnabled: true,
  lastScanAt: null,
  lastScanResult: null,
  lastPingAt: null,
  lastGscAt: null,
  gscSummary: null,
  trends: null,
  lastReportAt: null,
}

function isMissingTable(e: unknown): boolean {
  const code = (e as { code?: string })?.code
  return code === "P2021" || code === "P2022"
}

export async function getSeoSettings(): Promise<SeoSettingsView> {
  try {
    const row = await prisma.seoSettings.findUnique({ where: { id: "default" } })
    if (!row) return { ...DEFAULTS, updatedAt: null, migrated: true }
    return {
      templates: (row.templates as SeoTemplates | null) ?? {},
      aiBots: { ...defaultAiBots(), ...((row.aiBots as Record<string, boolean> | null) ?? {}) },
      llmsAuto: row.llmsAuto,
      llmsIntro: row.llmsIntro,
      indexNowEnabled: row.indexNowEnabled,
      indexNowKey: row.indexNowKey,
      qualityGateEnabled: row.qualityGateEnabled,
      qualityGateMinScore: row.qualityGateMinScore,
      viralThreshold: row.viralThreshold,
      competitors: row.competitors,
      visibilityEnabled: row.visibilityEnabled,
      visibilityPerRun: row.visibilityPerRun,
      reportEnabled: row.reportEnabled,
      reportEmail: row.reportEmail,
      privateJobLimit: row.privateJobLimit,
      scheduleEnabled: row.scheduleEnabled,
      lastScanAt: row.lastScanAt,
      lastScanResult: row.lastScanResult,
      lastPingAt: row.lastPingAt,
      lastGscAt: row.lastGscAt,
      gscSummary: row.gscSummary,
      trends: row.trends,
      lastReportAt: row.lastReportAt,
      updatedAt: row.updatedAt,
      migrated: true,
    }
  } catch (e) {
    if (isMissingTable(e)) return { ...DEFAULTS, updatedAt: null, migrated: false }
    throw e
  }
}

/** Settings for public pages (robots, metadata): never throws, falls back to defaults. */
export async function getSeoSettingsSafe(): Promise<SeoSettingsView> {
  try {
    return await getSeoSettings()
  } catch {
    return { ...DEFAULTS, updatedAt: null, migrated: false }
  }
}

const templateEntry = z.object({
  title: z.string().max(200).optional(),
  description: z.string().max(400).optional(),
  enabled: z.boolean().optional(),
})

export const seoSettingsPatchSchema = z
  .object({
    templates: z.partialRecord(z.enum(SEO_ENTITY_TYPES), templateEntry),
    aiBots: z.record(z.string().max(60), z.boolean()),
    llmsAuto: z.boolean(),
    llmsIntro: z.string().max(4000).nullable(),
    indexNowEnabled: z.boolean(),
    qualityGateEnabled: z.boolean(),
    qualityGateMinScore: z.number().int().min(0).max(100),
    viralThreshold: z.number().min(1.2).max(50),
    competitors: z.array(z.string().trim().toLowerCase().max(120)).max(25),
    visibilityEnabled: z.boolean(),
    visibilityPerRun: z.number().int().min(1).max(30),
    reportEnabled: z.boolean(),
    reportEmail: z.email().nullable().or(z.literal("").transform(() => null)),
    privateJobLimit: z.number().int().min(0).max(20000),
    scheduleEnabled: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update")

export type SeoSettingsPatch = z.infer<typeof seoSettingsPatchSchema>

export async function saveSeoSettings(patch: SeoSettingsPatch & { indexNowKey?: string }, userId?: string | null) {
  const data: Prisma.SeoSettingsUncheckedCreateInput = { id: "default", updatedById: userId ?? null }
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined) (data as Record<string, unknown>)[k] = v
  }
  // Turning IndexNow on for the first time mints the site key.
  if (patch.indexNowEnabled) {
    const current = await prisma.seoSettings.findUnique({ where: { id: "default" }, select: { indexNowKey: true } })
    if (!current?.indexNowKey && !patch.indexNowKey) data.indexNowKey = randomBytes(16).toString("hex")
  }
  const { id: _id, ...update } = data
  await prisma.seoSettings.upsert({ where: { id: "default" }, create: data, update })
  return getSeoSettings()
}

/** Internal bookkeeping writes from the scan / cron (never touches user-edited fields). */
export async function recordSeoState(data: Partial<Pick<Prisma.SeoSettingsUncheckedUpdateInput, "lastScanAt" | "lastScanResult" | "lastPingAt" | "lastGscAt" | "gscSummary" | "trends" | "lastReportAt">>) {
  await prisma.seoSettings.upsert({
    where: { id: "default" },
    create: { id: "default", ...(data as Prisma.SeoSettingsUncheckedCreateInput) },
    update: data,
  })
}
