import { spawn } from "node:child_process"
import { createRequire } from "node:module"
import type { ShiftTask } from "./task"

const TSX = createRequire(import.meta.url).resolve("tsx/cli")

/** The SEO scripts keep their own state and exit codes, so they run as separate programs. */
function runScript(script: string, args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [TSX, script, ...args], { stdio: "inherit", windowsHide: true, timeout: timeoutMs })
    child.on("error", reject)
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`${script} stopped with ${code === null ? "a time-out" : `code ${code}`}`))))
  })
}

export function seoTasks(): ShiftTask[] {
  const step = (name: string, run: () => Promise<void>): ShiftTask => ({ name, write: async () => { await run(); return [] } })
  return [
    step("SEO scan", () => runScript("scripts/seo/run.ts", ["--tier", "auto"], 12 * 60_000)),
    step("SEO autopilot", () => runScript("scripts/seo-agent/run.ts", ["--scheduled"], 15 * 60_000)),
  ]
}
