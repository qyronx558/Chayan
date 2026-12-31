/**
 * Fills PrivateJob.country / city from the location text for jobs saved before
 * those fields existed. Safe to re-run: only rows without a country are read.
 *
 *   npx tsx scripts/backfill-job-geo.ts
 *
 * With --recheck it instead lists saved cities that the current rules spell
 * differently ("Hybrid in Bangalore" → Bengaluru). Add --apply to save them.
 * Feed jobs don't need this: the next feed sync corrects them by itself.
 *
 *   npx tsx scripts/backfill-job-geo.ts --recheck [--apply]
 */
import { PrismaClient } from "@prisma/client"
import { canonicalCity, parseLocation } from "../src/lib/private-jobs/geo"

const prisma = new PrismaClient()

async function main() {
  let cursor: string | undefined
  let scanned = 0
  let filled = 0
  for (;;) {
    const rows = await prisma.privateJob.findMany({
      where: { country: null, location: { not: null } },
      select: { id: true, location: true, remotePolicy: true },
      orderBy: { id: "asc" },
      take: 500,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    })
    if (!rows.length) break
    cursor = rows[rows.length - 1].id
    scanned += rows.length
    for (const r of rows) {
      const geo = parseLocation(r.location)
      if (!geo.country && !geo.city) continue
      await prisma.privateJob.update({ where: { id: r.id }, data: { country: geo.country, city: geo.city } })
      filled++
    }
    console.log(`  scanned ${scanned}, filled ${filled}`)
  }
  console.log(`Done: ${filled} of ${scanned} jobs now have a country/city.`)
}

async function recheckCities(isApplying: boolean) {
  const jobs = await prisma.privateJob.findMany({
    where: { feedId: null, city: { not: null } },
    select: { id: true, city: true, location: true, country: true },
  })
  let changed = 0
  for (const job of jobs) {
    const city = canonicalCity(job.city) ?? parseLocation(job.location, { country: job.country }).city
    if (city === job.city) continue
    changed++
    console.log(`  ${job.id}: ${job.city} → ${city ?? "(no city)"}`)
    if (isApplying) await prisma.privateJob.update({ where: { id: job.id }, data: { city } })
  }
  console.log(`${changed} of ${jobs.length} jobs ${isApplying ? "corrected" : "would change; add --apply to save"}.`)
}

const run = process.argv.includes("--recheck") ? recheckCities(process.argv.includes("--apply")) : main()

run
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
