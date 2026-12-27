import path from "node:path"
import { fileURLToPath } from "node:url"
import { revalidateSite } from "../ingest/site"
import { DatabaseWindow, runTasks, type ShiftTask } from "./task"

export function isStartedDirectly(moduleUrl: string): boolean {
  return process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(moduleUrl)
}

export function numberOption(name: string, fallback: number): number {
  const value = process.argv.find((arg) => arg.startsWith(`--${name}=`))?.split("=")[1]
  return value === undefined ? fallback : Number(value)
}

/** Runs one task of the shift by itself, from the command line. */
export async function runStandalone(task: ShiftTask): Promise<void> {
  const log = (message: string) => console.log(message)
  const { changes, failures } = await runTasks([task], { log, isDryRun: process.argv.includes("--dry-run"), database: new DatabaseWindow() })
  const missed = await revalidateSite(changes, log)
  if (failures.size || missed.length) process.exitCode = 1
}
