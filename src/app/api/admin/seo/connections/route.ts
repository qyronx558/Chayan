import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { CREDENTIAL_NAMES, credentialStatus, isCredentialGroup, loadSeoCredentials, parseServiceAccount, removeCredentials, saveCredentials, type CredentialName } from "@/lib/seo/credentials"
import { testConnection } from "@/lib/seo/connections"

export const dynamic = "force-dynamic"

/** Connections (API keys) for the SEO panel: status, save, test, remove. Values are never returned. */
export async function GET() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    return NextResponse.json({ success: true, ...(await credentialStatus()) })
  } catch (e) {
    return seoError(e)
  }
}

const bodySchema = z.object({
  group: z.string(),
  action: z.enum(["save", "test"]).default("save"),
  values: z.record(z.string(), z.string().max(10_000)).default({}),
  /** A pasted Google service-account JSON key file. */
  serviceAccountJson: z.string().max(20_000).optional(),
})

export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = bodySchema.safeParse(await readJson(req))
  if (!parsed.success || !isCredentialGroup(parsed.data.group)) return badRequest("Unknown connection")
  const { group, action, serviceAccountJson } = parsed.data
  try {
    if (action === "test") {
      await loadSeoCredentials(true)
      return NextResponse.json({ success: true, test: await testConnection(group) })
    }
    const values: Partial<Record<CredentialName, string>> = {}
    for (const [k, v] of Object.entries(parsed.data.values)) if ((CREDENTIAL_NAMES as string[]).includes(k)) values[k as CredentialName] = v
    if (group === "gsc" && serviceAccountJson?.trim()) {
      const sa = parseServiceAccount(serviceAccountJson)
      if (!sa) return badRequest("That is not a service-account JSON key (it needs client_email and private_key).")
      Object.assign(values, sa)
    }
    const changed = await saveCredentials(group, values, g.user.id)
    if (!changed) return badRequest("Nothing to save")
    await seoAudit("SEO_CONNECTION_SAVE", "SeoSettings", group, g.user.id, { group, fields: Object.keys(values) })
    // Test right away so the admin sees whether it works.
    return NextResponse.json({ success: true, test: await testConnection(group) })
  } catch (e) {
    return seoError(e)
  }
}

export async function DELETE(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const group = new URL(req.url).searchParams.get("group") ?? ""
  if (!isCredentialGroup(group)) return badRequest("Unknown connection")
  try {
    await removeCredentials(group, g.user.id)
    await seoAudit("SEO_CONNECTION_REMOVE", "SeoSettings", group, g.user.id, { group })
    return NextResponse.json({ success: true })
  } catch (e) {
    return seoError(e)
  }
}
