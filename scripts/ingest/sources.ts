import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { sha256 } from "../../src/lib/ingest/normalize"
import type { SourceDef } from "../../src/lib/ingest/types"

const SOURCES_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "sources")

/** "frequent": central and state. "due": busy boards and boards where a result, admit card or link is expected. */
export const TIERS = ["central", "state", "frequent", "district", "due"] as const
export type Tier = (typeof TIERS)[number]

export interface SourceChoice {
  tier?: Tier
  shard?: { k: number; n: number }
  source?: string
}

export function loadSources(dir = SOURCES_DIR): SourceDef[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")) as SourceDef[])
    .filter((s) => !s.disabled)
}

/** Stable shard assignment: a source always lands in the same shard. */
export function inShard(id: string, shard?: { k: number; n: number }): boolean {
  if (!shard) return true
  return (parseInt(sha256(id).slice(0, 8), 16) % shard.n) + 1 === shard.k
}

/** An explicit --source runs even when that source is switched off; tiers skip disabled sources. */
export function selectSources(all: SourceDef[], choice: SourceChoice, due: Set<string> = new Set()): SourceDef[] {
  if (choice.source) return all.filter((s) => s.id === choice.source)
  return all.filter((s) => !s.disabled && isInTier(s, choice.tier, due) && inShard(s.id, choice.shard))
}

function isInTier(source: SourceDef, tier: Tier | undefined, due: Set<string>): boolean {
  // District files can only be read from India, so their watches wait for the district run.
  if (tier === "due") return source.level !== "DISTRICT" && (source.schedule === "busy" || due.has(source.id))
  if (tier === "frequent") return source.level !== "DISTRICT"
  return !tier || source.level === tier.toUpperCase()
}
