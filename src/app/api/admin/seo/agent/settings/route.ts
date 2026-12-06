import { NextRequest, NextResponse } from "next/server"
import { writeAuditEvent } from "@/lib/audit"
import { badRequest, readJson, seoError, seoGuard } from "@/lib/seo/api"
import { computeEligibility } from "@/lib/seo-agent/outcomes"
import { AGENT_SETTING_DEFAULTS, agentSettingsPatchSchema, getAgentSettings, saveAgentSettings } from "@/lib/seo-agent/settings"
import type { AgentId } from "@/lib/seo-agent/types"

export const dynamic = "force-dynamic"

export async function GET() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    return NextResponse.json({ success: true, settings: await getAgentSettings(), defaults: AGENT_SETTING_DEFAULTS })
  } catch (e) {
    return seoError(e)
  }
}

/** Partial update. Turning autopilot on for an agent is refused until it is eligible. */
export async function PATCH(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = agentSettingsPatchSchema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid settings")
  try {
    const before = await getAgentSettings()
    let eligible: Set<AgentId> | undefined
    if (parsed.data.modes && Object.values(parsed.data.modes).includes("autopilot")) {
      const e = await computeEligibility(parsed.data.eligibility ?? before.eligibility)
      eligible = new Set((Object.keys(e) as AgentId[]).filter((k) => e[k].eligible))
    }
    const settings = await saveAgentSettings(parsed.data, g.user.id, eligible)
    const changed = Object.keys(parsed.data)
    await writeAuditEvent({
      action: "UPDATE",
      entityType: "SeoAgentSettings",
      entityId: "default",
      actorId: g.user.id,
      actorRole: g.user.role,
      summary: parsed.data.enabled === false ? "SEO autopilot switched OFF (kill switch)" : parsed.data.enabled ? "SEO autopilot switched ON" : `SEO autopilot settings changed: ${changed.join(", ")}`,
      diff: { before: Object.fromEntries(changed.map((k) => [k, (before as unknown as Record<string, unknown>)[k]])), after: parsed.data as Record<string, unknown> },
    })
    return NextResponse.json({ success: true, settings })
  } catch (e) {
    if (e instanceof Error && /autopilot|approval/.test(e.message)) return badRequest(e.message)
    return seoError(e, "Could not save settings")
  }
}
