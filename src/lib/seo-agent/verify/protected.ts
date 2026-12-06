import type { SeoEntityType } from "@/lib/seo/types"
import { BODY_FIELDS, SEO_LAYER_FIELDS } from "../registry"
import type { AgentId, ChangeSet, CheckResult } from "../types"

/**
 * Gate 1: an agent may only write the fields the registry gives it. Fact fields
 * (dates, fees, vacancies, eligibility, links…) are in no allowlist, so they can
 * never be written, whatever the model returns.
 */
export function checkProtectedFields(agent: AgentId, type: SeoEntityType, change: ChangeSet): CheckResult {
  const allowedSeo = new Set(SEO_LAYER_FIELDS[agent])
  const allowedBody = new Set<string>(agent === "body" ? BODY_FIELDS[type] : [])
  const bad: string[] = []
  for (const k of Object.keys(change.seo ?? {})) if (!allowedSeo.has(k)) bad.push(k)
  for (const k of Object.keys(change.content ?? {})) if (!allowedBody.has(k)) bad.push(k)
  return bad.length
    ? { id: "protected", label: "Only allowed fields", status: "fail", detail: `Tried to write protected field(s): ${bad.join(", ")}` }
    : { id: "protected", label: "Only allowed fields", status: "pass", detail: "No fact field (dates, fees, vacancies, eligibility, links) was touched." }
}
