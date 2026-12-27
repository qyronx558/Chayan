import { mergeRevalidations, type Revalidation } from "../ingest/site"

export type Log = (message: string) => void

/**
 * One job of a shift. Neon bills for the time it is awake, so all tasks look things up together,
 * do their slow work with the database closed, and save together at the end.
 */
export interface ShiftTask {
  name: string
  /** Lookups in the database. Left out when nothing has to be looked up. */
  read?: () => Promise<void>
  /** Web sites, agents and link checks. Must not use the database. */
  work?: () => Promise<void>
  /** Saves the results and returns the pages that changed. */
  write?: () => Promise<Revalidation[]>
  /** False when there is nothing worth opening the database for. */
  hasResults?: () => boolean
}

/** Counts how long the database is in use, and closes it after every use. */
export class DatabaseWindow {
  openings = 0
  private openMs = 0

  constructor(private readonly close: () => Promise<void> = disconnectPrisma) {}

  get seconds(): number {
    return Math.round(this.openMs / 1000)
  }

  async during<T>(work: () => Promise<T>): Promise<T> {
    const startedAt = Date.now()
    this.openings++
    try {
      return await work()
    } finally {
      await this.close()
      this.openMs += Date.now() - startedAt
    }
  }
}

async function disconnectPrisma(): Promise<void> {
  const { prisma } = await import("../../src/lib/prisma")
  await prisma.$disconnect()
}

export interface TaskOptions {
  log: Log
  isDryRun: boolean
  database: DatabaseWindow
}

export interface TaskOutcome {
  changes: Revalidation[]
  /** Task name → what went wrong. One failed task never stops the others. */
  failures: Map<string, string>
}

export async function runTasks(tasks: ShiftTask[], { log, isDryRun, database }: TaskOptions): Promise<TaskOutcome> {
  const failures = new Map<string, string>()
  const attempt = async <T>(task: ShiftTask, step: (() => Promise<T>) | undefined): Promise<T | undefined> => {
    if (!step || failures.has(task.name)) return undefined
    try {
      return await step()
    } catch (error) {
      failures.set(task.name, error instanceof Error ? error.message : String(error))
      log(`! ${task.name} failed: ${failures.get(task.name)}`)
      return undefined
    }
  }

  const readers = tasks.filter((task) => task.read)
  if (readers.length) await database.during(async () => { for (const task of readers) await attempt(task, task.read) })

  for (const task of tasks) {
    if (task.work) log(`== ${task.name}`)
    await attempt(task, task.work)
  }

  const changes: Revalidation[] = []
  const writers = tasks.filter((task) => task.write && !failures.has(task.name) && (task.hasResults?.() ?? true))
  if (writers.length && !isDryRun) {
    await database.during(async () => {
      for (const task of writers) {
        log(`== saving: ${task.name}`)
        changes.push(...((await attempt(task, task.write)) ?? []))
      }
    })
  }
  return { changes: mergeRevalidations(changes), failures }
}
