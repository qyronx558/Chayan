import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { SEO_ENTITY_TYPES, type SeoEntityType } from "@/lib/seo/types"
import { AGENTS } from "./registry"
import { AGENT_IDS, AGENT_MODES, type AgentId, type AgentMode, type EligibilityRules, type PriorityWeights } from "./types"
import { UserFacingError } from "@/lib/user-facing-error"

/**
 * Autopilot settings: one row ("default"). Precedence is row → built-in default.
 * Everything a super admin can tune lives here; the engine reads nothing else.
 */

export const DEFAULT_WEIGHTS: PriorityWeights = { impressions: 1, views: 0.6, quickWin: 3, ai: 0.8, velocity: 0.5 }
export const DEFAULT_ELIGIBILITY: EligibilityRules = { minDecided: 50, minApprovalRate: 0.9, revertWindowDays: 30 }

export interface AgentSettingsView {
  enabled: boolean
  scheduleEnabled: boolean
  modes: Record<AgentId, AgentMode>
  entityTypes: SeoEntityType[]
  maxTasksPerRun: number
  maxLlmCallsPerRun: number
  maxAppliesPerDay: number
  monthlyBudgetInr: number
  priceInPerMInr: number
  priceOutPerMInr: number
  minPriority: number
  cooldownDays: number
  rejectCooldownDays: number
  measureDays: number
  autoRevert: boolean
  criticMode: "all" | "body" | "off"
  draftModel: string | null
  criticModel: string | null
  groqFallback: boolean
  batchMode: boolean
  shards: number
  weights: PriorityWeights
  eligibility: EligibilityRules
  bannedPhrases: string[]
  maxKeywordDensity: number
  lastOutcomeAt: Date | null
  updatedAt: Date | null
  migrated: boolean
}

export const DEFAULT_MODES = Object.fromEntries(AGENTS.map((a) => [a.id, a.defaultMode])) as Record<AgentId, AgentMode>

export const AGENT_SETTING_DEFAULTS: Omit<AgentSettingsView, "migrated" | "updatedAt" | "lastOutcomeAt"> = {
  enabled: false,
  scheduleEnabled: true,
  modes: DEFAULT_MODES,
  entityTypes: [...SEO_ENTITY_TYPES],
  maxTasksPerRun: 40,
  maxLlmCallsPerRun: 30,
  maxAppliesPerDay: 25,
  monthlyBudgetInr: 500,
  priceInPerMInr: 8.5,
  priceOutPerMInr: 34,
  minPriority: 0,
  cooldownDays: 30,
  rejectCooldownDays: 30,
  measureDays: 28,
  autoRevert: false,
  criticMode: "all",
  draftModel: null,
  criticModel: null,
  groqFallback: false,
  batchMode: false,
  shards: 1,
  weights: DEFAULT_WEIGHTS,
  eligibility: DEFAULT_ELIGIBILITY,
  bannedPhrases: [],
  maxKeywordDensity: 0.035,
}

function normalizeModes(v: unknown): Record<AgentId, AgentMode> {
  const out = { ...DEFAULT_MODES }
  if (v && typeof v === "object") {
    for (const id of AGENT_IDS) {
      const m = (v as Record<string, unknown>)[id]
      if (typeof m === "string" && (AGENT_MODES as readonly string[]).includes(m)) out[id] = m as AgentMode
    }
  }
  // Agents that may never run unattended are clamped, whatever the row says.
  for (const a of AGENTS) if (!a.autopilotAllowed && out[a.id] === "autopilot") out[a.id] = "propose"
  return out
}

const isMissingTable = (e: unknown) => ["P2021", "P2022"].includes((e as { code?: string })?.code ?? "")

export async function getAgentSettings(): Promise<AgentSettingsView> {
  try {
    const row = await prisma.seoAgentSettings.findUnique({ where: { id: "default" } })
    if (!row) return { ...AGENT_SETTING_DEFAULTS, lastOutcomeAt: null, updatedAt: null, migrated: true }
    const types = row.entityTypes.filter((t): t is SeoEntityType => (SEO_ENTITY_TYPES as readonly string[]).includes(t))
    return {
      enabled: row.enabled,
      scheduleEnabled: row.scheduleEnabled,
      modes: normalizeModes(row.modes),
      entityTypes: types.length ? types : [...SEO_ENTITY_TYPES],
      maxTasksPerRun: row.maxTasksPerRun,
      maxLlmCallsPerRun: row.maxLlmCallsPerRun,
      maxAppliesPerDay: row.maxAppliesPerDay,
      monthlyBudgetInr: row.monthlyBudgetInr,
      priceInPerMInr: row.priceInPerMInr,
      priceOutPerMInr: row.priceOutPerMInr,
      minPriority: row.minPriority,
      cooldownDays: row.cooldownDays,
      rejectCooldownDays: row.rejectCooldownDays,
      measureDays: row.measureDays,
      autoRevert: row.autoRevert,
      criticMode: row.criticMode === "body" || row.criticMode === "off" ? row.criticMode : "all",
      draftModel: row.draftModel,
      criticModel: row.criticModel,
      groqFallback: row.groqFallback,
      batchMode: row.batchMode,
      shards: row.shards,
      weights: { ...DEFAULT_WEIGHTS, ...((row.weights as Partial<PriorityWeights> | null) ?? {}) },
      eligibility: { ...DEFAULT_ELIGIBILITY, ...((row.eligibility as Partial<EligibilityRules> | null) ?? {}) },
      bannedPhrases: row.bannedPhrases,
      maxKeywordDensity: row.maxKeywordDensity,
      lastOutcomeAt: row.lastOutcomeAt,
      updatedAt: row.updatedAt,
      migrated: true,
    }
  } catch (e) {
    if (isMissingTable(e)) return { ...AGENT_SETTING_DEFAULTS, lastOutcomeAt: null, updatedAt: null, migrated: false }
    throw e
  }
}

const weight = z.number().min(0).max(10)

export const agentSettingsPatchSchema = z
  .object({
    enabled: z.boolean(),
    scheduleEnabled: z.boolean(),
    modes: z.partialRecord(z.enum(AGENT_IDS), z.enum(AGENT_MODES)),
    entityTypes: z.array(z.enum(SEO_ENTITY_TYPES)).min(1),
    maxTasksPerRun: z.number().int().min(1).max(2000),
    maxLlmCallsPerRun: z.number().int().min(0).max(2000),
    maxAppliesPerDay: z.number().int().min(0).max(5000),
    monthlyBudgetInr: z.number().min(0).max(1_000_000),
    priceInPerMInr: z.number().min(0).max(100_000),
    priceOutPerMInr: z.number().min(0).max(100_000),
    minPriority: z.number().min(0).max(1000),
    cooldownDays: z.number().int().min(1).max(365),
    rejectCooldownDays: z.number().int().min(1).max(365),
    measureDays: z.number().int().min(7).max(90),
    autoRevert: z.boolean(),
    criticMode: z.enum(["all", "body", "off"]),
    draftModel: z.string().trim().max(80).nullable().transform((v) => v || null),
    criticModel: z.string().trim().max(80).nullable().transform((v) => v || null),
    groqFallback: z.boolean(),
    batchMode: z.boolean(),
    shards: z.number().int().min(1).max(16),
    weights: z.object({ impressions: weight, views: weight, quickWin: weight, ai: weight, velocity: weight }),
    eligibility: z.object({ minDecided: z.number().int().min(5).max(1000), minApprovalRate: z.number().min(0.5).max(1), revertWindowDays: z.number().int().min(1).max(180) }),
    bannedPhrases: z.array(z.string().trim().toLowerCase().min(2).max(80)).max(300),
    maxKeywordDensity: z.number().min(0.01).max(0.1),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update")

export type AgentSettingsPatch = z.infer<typeof agentSettingsPatchSchema>

export async function saveAgentSettings(patch: AgentSettingsPatch, userId?: string | null, eligibleAgents?: Set<AgentId>) {
  const current = await getAgentSettings()
  const data: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) data[k] = v
  if (patch.modes) {
    const modes = { ...current.modes, ...patch.modes }
    for (const a of AGENTS) {
      if (modes[a.id] !== "autopilot" || current.modes[a.id] === "autopilot") continue
      if (!a.autopilotAllowed) throw new UserFacingError(`${a.label} always needs approval: autopilot is not available for it`, 400)
      if (eligibleAgents && !eligibleAgents.has(a.id)) throw new UserFacingError(`${a.label} has not earned autopilot yet: keep approving its proposals first`, 400)
    }
    data.modes = normalizeModes(modes)
  }
  if (patch.weights) data.weights = patch.weights as unknown as Prisma.InputJsonValue
  if (patch.eligibility) data.eligibility = patch.eligibility as unknown as Prisma.InputJsonValue
  await prisma.seoAgentSettings.upsert({
    where: { id: "default" },
    create: { id: "default", ...data, updatedById: userId ?? null } as Prisma.SeoAgentSettingsUncheckedCreateInput,
    update: { ...data, updatedById: userId ?? null } as Prisma.SeoAgentSettingsUncheckedUpdateInput,
  })
  return getAgentSettings()
}

/** Bookkeeping writes from the runner (never user-edited fields). */
export async function recordAgentState(data: { lastOutcomeAt?: Date; modes?: Record<AgentId, AgentMode> }) {
  await prisma.seoAgentSettings.upsert({
    where: { id: "default" },
    create: { id: "default", ...data } as Prisma.SeoAgentSettingsUncheckedCreateInput,
    update: data as Prisma.SeoAgentSettingsUncheckedUpdateInput,
  })
}
