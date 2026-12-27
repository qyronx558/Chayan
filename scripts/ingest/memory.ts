import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import type { BotRuntimeConfig } from "../../src/lib/ingest/control"
import { urlHash } from "../../src/lib/ingest/normalize"
import type { Taxonomy } from "./transport"

export interface RunSettings {
  config: BotRuntimeConfig
  dueSources: string[]
  taxonomy: Taxonomy
}

/**
 * What the last run learned, kept on the runner between runs. A check that finds
 * nothing new is answered from here, so it never wakes the database.
 */
interface Snapshot extends RunSettings {
  savedAt: string
  handled: string[]
  failures: Record<string, number>
}

/** A little over a day, so the daily shift always finds yesterday's settings. */
const MAX_AGE_MS = 26 * 3_600_000
const MAX_HANDLED = 60_000
const MAX_FAILURES = 3
const SHORT_HASH = 16
const DEFAULT_FILE = path.resolve(process.env.INGEST_MEMORY_FILE || ".ingest-memory/state.json")

const keyOf = (url: string) => urlHash(url).slice(0, SHORT_HASH)

export class RunMemory {
  private readonly handled: Set<string>
  private readonly failures: Map<string, number>

  private constructor(
    private readonly file: string,
    private snapshot: Snapshot | null,
  ) {
    this.handled = new Set(snapshot?.handled)
    this.failures = new Map(Object.entries(snapshot?.failures ?? {}))
  }

  static load(file: string = DEFAULT_FILE): RunMemory {
    return new RunMemory(file, readSnapshot(file))
  }

  /** What the last run read from the database, or null when that is too old to rely on. */
  recent(now: Date): RunSettings | null {
    if (!this.snapshot || now.getTime() - Date.parse(this.snapshot.savedAt) > MAX_AGE_MS) return null
    return this.snapshot
  }

  isHandled(url: string): boolean {
    return this.handled.has(keyOf(url))
  }

  remember(urls: string[]): void {
    for (const url of urls) {
      this.handled.delete(keyOf(url))
      this.handled.add(keyOf(url))
      this.failures.delete(keyOf(url))
    }
  }

  /** A notice that failed three times is left alone, like in the database. */
  rememberFailure(url: string): void {
    const count = (this.failures.get(keyOf(url)) ?? 0) + 1
    if (count >= MAX_FAILURES) this.remember([url])
    else this.failures.set(keyOf(url), count)
  }

  refresh(settings: RunSettings, now: Date): void {
    this.snapshot = { ...settings, savedAt: now.toISOString(), handled: [], failures: {} }
  }

  save(): void {
    if (!this.snapshot) return
    mkdirSync(path.dirname(this.file), { recursive: true })
    const snapshot: Snapshot = { ...this.snapshot, handled: [...this.handled].slice(-MAX_HANDLED), failures: Object.fromEntries(this.failures) }
    writeFileSync(this.file, JSON.stringify(snapshot))
  }
}

function readSnapshot(file: string): Snapshot | null {
  if (!existsSync(file)) return null
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Snapshot
  } catch (error) {
    console.warn(`[ingest] ignoring unreadable run memory: ${error instanceof Error ? error.message : error}`)
    return null
  }
}
