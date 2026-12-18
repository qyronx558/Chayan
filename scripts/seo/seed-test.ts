/**
 * Seeds a THROWAWAY database with fixtures for tests/integration/seo-local.
 * Refuses to run unless DATABASE_URL points at localhost.
 */
import { prisma } from "../../src/lib/prisma"
import { countBatch, parseTrackBatch } from "../../src/lib/analytics/ingest"
import { saveBatchCounters } from "../../src/lib/analytics/counter-store"

if (!/@(127\.0\.0\.1|localhost)[:/]/.test(process.env.DATABASE_URL ?? "")) {
  console.error("seed-test only runs against a local database (DATABASE_URL must be localhost).")
  process.exit(1)
}

async function main() {
  const cat = await prisma.category.create({ data: { name: "SSC", slug: "ssc" } })
  const dep = await prisma.department.create({ data: { name: "Staff Selection Commission", slug: "ssc" } as never })
  const day = 86400000
  const job = await prisma.job.create({ data: {
    title: "SSC CGL 2026 Notification", slug: "ssc-cgl-2026", departmentId: dep.id, categoryId: cat.id,
    summary: "SSC has released the CGL 2026 notification for 14582 posts. Graduates can apply online until the last date on the official website.",
    totalVacancies: 14582, education: "Graduate", ageLimit: "18-32", applicationFee: "Rs 100", selectionProcess: "Tier 1, Tier 2",
    lastDate: new Date(Date.now() + 20 * day), officialNotification: "https://ssc.gov.in/cgl.pdf",
  } })
  await prisma.job.create({ data: { title: "Old Clerk Job", slug: "old-clerk-job", departmentId: dep.id, categoryId: cat.id, lastDate: new Date(Date.now() - 20 * day), status: "ACTIVE" } })
  await prisma.job.create({ data: { title: "SSC CGL 2026 Notification", slug: "ssc-cgl-2026-dup", departmentId: dep.id, categoryId: cat.id, summary: "x".repeat(200), totalVacancies: 10, education: "a", ageLimit: "b" } })
  await prisma.result.create({ data: { title: "SSC CGL 2025 Result", slug: "ssc-cgl-2025-result", departmentId: dep.id, categoryId: cat.id, description: "Result declared", pdfUrl: "https://ssc.gov.in/r.pdf", resultDate: new Date() } })
  await prisma.result.create({ data: { title: "SSC CGL 2026 Result", slug: "ssc-cgl-2026-result", departmentId: dep.id, categoryId: cat.id, jobId: null } })
  await prisma.blogPost.create({ data: { title: "How to prepare for SSC CGL", slug: "prepare-ssc-cgl", content: "<h2>Plan</h2><p>" + "study ".repeat(300) + "</p>", published: true, excerpt: "A practical plan." } })
  const views: Array<{ path: string; referrer: string | null; at: Date }> = []
  for (let i = 0; i < 40; i++) views.push({ path: "/apply/ssc-cgl-2026", referrer: i % 3 === 0 ? "https://chatgpt.com/" : i % 3 === 1 ? "https://www.google.com/" : null, at: new Date(Date.now() - (i < 30 ? 1 : 50) * 3600000) })
  for (let i = 0; i < 5; i++) views.push({ path: "/blog/prepare-ssc-cgl", referrer: "https://www.perplexity.ai/", at: new Date(Date.now() - 3 * day) })
  for (const view of views) {
    const batch = parseTrackBatch({ views: [{ path: view.path, referrer: view.referrer ?? undefined, newSession: true }] })
    await saveBatchCounters(countBatch(batch, { isHuman: true, device: "mobile", siteHost: "chayanjobs.in", now: view.at }))
  }
  await prisma.searchQuery.createMany({ data: [1, 2, 3].map(() => ({ term: "rrb ntpc 2026", resultCount: 0 })) })
  const vitals = parseTrackBatch({ vitals: [{ path: "/apply/ssc-cgl-2026", metrics: Array.from({ length: 6 }, (_, i) => ({ metric: "LCP", value: 2000 + i * 300 })) }] })
  await saveBatchCounters(countBatch(vitals, { isHuman: true, device: "mobile", siteHost: "chayanjobs.in", now: new Date() }))
  console.log("seeded", job.id)
}
main().finally(() => prisma.$disconnect())
