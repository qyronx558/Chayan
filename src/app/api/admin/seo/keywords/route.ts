import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { badRequest, readJson, seoAudit, seoError, seoGuard } from "@/lib/seo/api"

export const dynamic = "force-dynamic"

const addSchema = z.object({
  keywords: z.array(z.string().trim().toLowerCase().min(2).max(200)).min(1).max(100),
  cluster: z.string().trim().max(80).optional(),
  targetPath: z.string().trim().max(500).optional(),
})

export async function GET() {
  const g = await seoGuard()
  if (!g.ok) return g.response
  try {
    const keywords = await prisma.seoKeyword.findMany({ orderBy: [{ cluster: "asc" }, { impressions: "desc" }] })
    return NextResponse.json({ success: true, keywords })
  } catch (e) {
    return seoError(e)
  }
}

export async function POST(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const parsed = addSchema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid input")
  const { keywords, cluster, targetPath } = parsed.data
  try {
    const r = await prisma.seoKeyword.createMany({
      data: [...new Set(keywords)].map((keyword) => ({ keyword, cluster: cluster || null, targetPath: targetPath || null })),
      skipDuplicates: true,
    })
    await seoAudit("SEO_KEYWORDS_ADD", "SeoKeyword", "bulk", g.user.id, { keywords, cluster })
    return NextResponse.json({ success: true, added: r.count })
  } catch (e) {
    return seoError(e)
  }
}

export async function DELETE(req: NextRequest) {
  const g = await seoGuard()
  if (!g.ok) return g.response
  const id = req.nextUrl.searchParams.get("id")
  if (!id) return badRequest("id is required")
  try {
    await prisma.seoKeyword.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (e) {
    return seoError(e)
  }
}
