import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { setTimeout as pause } from "node:timers/promises"

const DEFAULT_FILE = path.resolve(".ingest-memory/shift.lock")

/** No shift takes this long: Windows may have given the number of a crashed shift to another program. */
const MAX_AGE_MS = 6 * 3_600_000

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0) // signal 0 only asks whether the process exists
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM"
  }
}

function isAbandoned(file: string): boolean {
  return Date.now() - statSync(file).mtimeMs > MAX_AGE_MS || !isRunning(Number(readFileSync(file, "utf8")))
}

/** Takes the lock and returns how to give it back, or null while another shift is running. */
export function takeShiftLock(file: string = DEFAULT_FILE): (() => void) | null {
  mkdirSync(path.dirname(file), { recursive: true })
  if (existsSync(file) && isAbandoned(file)) rmSync(file, { force: true })
  try {
    writeFileSync(file, String(process.pid), { flag: "wx" })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return null
    throw error
  }
  return () => rmSync(file, { force: true })
}

/** Asks for the lock again and again, and gives up with null once `maxWaitMs` has passed. */
export async function waitForShiftLock(maxWaitMs: number, { file = DEFAULT_FILE, retryMs = 15_000 } = {}): Promise<(() => void) | null> {
  const deadline = Date.now() + maxWaitMs
  let giveBack = takeShiftLock(file)
  while (!giveBack && Date.now() < deadline) {
    await pause(retryMs)
    giveBack = takeShiftLock(file)
  }
  return giveBack
}
