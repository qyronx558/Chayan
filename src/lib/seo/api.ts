import { NextResponse } from "next/server"
import { requireSuperAdmin } from "@/lib/location-api"
import { writeAuditLog } from "@/lib/moderation"
import { loadSeoCredentials } from "./credentials"

/**
 * Every /api/admin/seo route starts with this: super admins only (middleware only checks isAdmin).
 * Also loads the API keys saved in the panel (cached for a minute) so the route can use them.
 */
export async function seoGuard() {
  const g = await requireSuperAdmin("Only super admins can use the SEO command center")
  if (g.ok) await loadSeoCredentials()
  return g
}

export function seoError(e: unknown, fallback = "Request failed") {
  const code = (e as { code?: string })?.code
  if (code === "P2021" || code === "P2022") {
    return NextResponse.json({ success: false, error: "SEO tables are missing - run `npx prisma migrate deploy` first.", migrate: true }, { status: 503 })
  }
  if (code === "P2025") return NextResponse.json({ success: false, error: "Not found" }, { status: 404 })
  return NextResponse.json({ success: false, error: e instanceof Error ? e.message : fallback }, { status: 500 })
}

export function badRequest(message: string) {
  return NextResponse.json({ success: false, error: message }, { status: 400 })
}

/** SEO edits go to the activity log with before/after so they can be reviewed and reverted. */
export async function seoAudit(action: string, entity: string, entityId: string, userId: string | undefined, details: unknown) {
  await writeAuditLog({ action, entity, entityId, userId, details: JSON.stringify(details).slice(0, 20000) })
}

export async function readJson<T = unknown>(req: Request): Promise<T | null> {
  return (await req.json().catch(() => null)) as T | null
}
