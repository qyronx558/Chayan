/**
 * Loads .env / .env.local for the ingest scripts (Next.js does this for the
 * site, plain `tsx` does not). Variables already set in the shell or in
 * GitHub Actions win over the files. Import this module FIRST.
 *
 * With --live only .env.newsroom is read: the settings of the public site, kept apart
 * so that no ordinary command can reach the live database by accident.
 */
import { existsSync } from "node:fs"
import path from "node:path"

const LIVE_FILE = ".env.newsroom"
const isLive = process.argv.includes("--live")

if (isLive && !existsSync(path.resolve(process.cwd(), LIVE_FILE))) {
  throw new Error(`${LIVE_FILE} is missing in ${process.cwd()} (see docs/newsroom-schedule.md)`)
}

for (const file of isLive ? [LIVE_FILE] : [".env.local", ".env"]) {
  const full = path.resolve(process.cwd(), file)
  if (existsSync(full)) {
    try {
      process.loadEnvFile(full) // never overrides variables that are already set
    } catch {
      // unreadable file - ignore, required vars are validated by the caller
    }
  }
}

if (isLive) {
  const missing = ["DATABASE_URL", "APP_URL", "CRON_SECRET"].filter((name) => !process.env[name]?.trim())
  if (missing.length) throw new Error(`${LIVE_FILE} has no ${missing.join(", ")}`)
  process.env.NEXT_PUBLIC_APP_URL ||= process.env.APP_URL
  process.env.INGEST_PUBLIC_URL ||= process.env.APP_URL
}

// Local default: the site the dev server serves. Node resolves "localhost" to
// ::1 first, but `npm run dev` listens on 127.0.0.1 only - so use the IPv4 address.
if (!process.env.INGEST_API_URL && process.env.NEXT_PUBLIC_APP_ENV === "local" && process.env.NEXT_PUBLIC_APP_URL) {
  process.env.INGEST_API_URL = process.env.NEXT_PUBLIC_APP_URL.replace("//localhost", "//127.0.0.1")
}
