/**
 * Read-only index audit. Lists indexes whose columns are a leading prefix of another
 * index on the same table (redundant: the longer one already serves those lookups),
 * and indexes that were never scanned since statistics were last reset.
 *
 *   DATABASE_URL=... npx tsx scripts/db/index-audit.ts
 *
 * Never-scanned results only mean something on production, after weeks of traffic.
 */
import { prisma } from "../../src/lib/prisma"

interface IndexRow {
  table: string
  index: string
  columns: string[]
  isUnique: boolean
  scans: number
  bytes: number
}

async function loadIndexes(): Promise<IndexRow[]> {
  const rows = await prisma.$queryRaw<Array<{ table: string; index: string; columns: string[]; isUnique: boolean; scans: bigint; bytes: bigint }>>`
    SELECT s.relname AS table, s.indexrelname AS index,
           array_agg(a.attname ORDER BY k.ord) AS columns,
           i.indisunique AS "isUnique", s.idx_scan AS scans,
           pg_relation_size(i.indexrelid) AS bytes
    FROM pg_stat_user_indexes s
    JOIN pg_index i ON i.indexrelid = s.indexrelid
    JOIN pg_class c ON c.oid = i.indexrelid
    JOIN pg_am m ON m.oid = c.relam AND m.amname = 'btree'
    CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
    WHERE s.schemaname = 'public' AND i.indpred IS NULL AND i.indexprs IS NULL
    GROUP BY s.relname, s.indexrelname, i.indisunique, s.idx_scan, i.indexrelid`
  return rows.map((row) => ({ ...row, scans: Number(row.scans), bytes: Number(row.bytes) }))
}

function isPrefixOf(shorter: string[], longer: string[]): boolean {
  return shorter.length < longer.length && shorter.every((column, i) => longer[i] === column)
}

function covers(other: IndexRow, candidate: IndexRow): boolean {
  if (other.table !== candidate.table || other.index === candidate.index) return false
  const sameColumns = other.columns.join() === candidate.columns.join()
  return isPrefixOf(candidate.columns, other.columns) || (sameColumns && other.isUnique)
}

function findRedundant(indexes: IndexRow[]) {
  return indexes.flatMap((candidate) => {
    if (candidate.isUnique) return []
    const coveredBy = indexes.find((other) => covers(other, candidate))
    return coveredBy ? [{ ...candidate, coveredBy: coveredBy.index }] : []
  })
}

function kib(bytes: number): string {
  return `${Math.round(bytes / 1024)} KiB`
}

async function main() {
  const indexes = await loadIndexes()
  const redundant = findRedundant(indexes)
  console.log(`\n${indexes.length} plain b-tree indexes in public schema.\n\nRedundant (leading prefix of another index):`)
  for (const row of redundant) console.log(`  ${row.table}.${row.index} (${row.columns.join(", ")}) covered by ${row.coveredBy}; ${row.scans} scans, ${kib(row.bytes)}`)
  const unused = indexes.filter((row) => row.scans === 0 && !row.isUnique).sort((a, b) => b.bytes - a.bytes)
  console.log(`\nNever scanned since stats reset (${unused.length}):`)
  for (const row of unused) console.log(`  ${row.table}.${row.index} (${row.columns.join(", ")}) ${kib(row.bytes)}`)
}

main()
  .catch((error) => {
    console.error("Index audit failed:", error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
