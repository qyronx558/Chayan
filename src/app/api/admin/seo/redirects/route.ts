import { NextRequest, NextResponse } from "next/server"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"
import { normalizePath, notFoundSuggestions } from "@/lib/seo/content-ops"

export const dynamic = "force-dynamic"

export async function GET() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    const [active, missing] = await Promise.all([
      prisma.seoRedirect.findMany({ where: { active: true }, orderBy: { updatedAt: "desc" }, take: 200 }),
      notFoundSuggestions(),
    ])
    return NextResponse.json({ success: true, active, missing })
  } catch (e) {
    return seoError(e)
  }
}

const upsertSchema = z.object({
  fromPath: z.string().trim().min(2).max(500),
  toPath: z.string().trim().min(1).max(500),
})

/** Create or update a redirect (also resolves a captured 404). */
export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = upsertSchema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid input")
  const fromPath = normalizePath(parsed.data.fromPath)
  const toPath = /^https?:\/\//i.test(parsed.data.toPath) ? parsed.data.toPath : normalizePath(parsed.data.toPath)
  if (fromPath === toPath) return badRequest("A page cannot redirect to itself")
  if (fromPath.startsWith("/admin") || fromPath.startsWith("/api")) return badRequest("Admin and API paths cannot be redirected")
  try {
    // No chains: a redirect may not point at another redirect's source.
    const chain = await prisma.seoRedirect.findFirst({ where: { fromPath: toPath, active: true }, select: { toPath: true } })
    const finalTo = chain?.toPath ?? toPath
    const row = await prisma.seoRedirect.upsert({
      where: { fromPath },
      create: { fromPath, toPath: finalTo, active: true, source: "manual" },
      update: { toPath: finalTo, active: true, source: "manual" },
    })
    await prisma.seoRedirect.updateMany({ where: { toPath: fromPath, active: true }, data: { toPath: finalTo } })
    revalidatePath(fromPath)
    await seoAudit("SEO_REDIRECT", "SeoRedirect", row.id, g.user.id, { fromPath, toPath: finalTo })
    return NextResponse.json({ success: true, redirect: row })
  } catch (e) {
    return seoError(e)
  }
}

/** Delete a redirect or dismiss a 404. */
export async function DELETE(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const id = req.nextUrl.searchParams.get("id")
  if (!id) return badRequest("id is required")
  try {
    const row = await prisma.seoRedirect.delete({ where: { id } })
    revalidatePath(row.fromPath)
    await seoAudit("SEO_REDIRECT_DELETE", "SeoRedirect", id, g.user.id, { fromPath: row.fromPath, toPath: row.toPath })
    return NextResponse.json({ success: true })
  } catch (e) {
    return seoError(e)
  }
}
