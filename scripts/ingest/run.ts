/**
 * ChayanJobs ingest bot - finds new official notices and stores verified,
 * structured posts in the moderation queue.
 *
 * With DATABASE_URL set (GitHub Actions) it writes straight to the database through
 * the same library code the site uses, and only calls the site once at the end to
 * refresh pages for auto-approved posts: no Vercel compute per notice. Without it
 * (or INGEST_TRANSPORT=http) it posts to /api/cron/ingest as before.
 *
 *   npx tsx scripts/ingest/run.ts --tier=central                 # all central sources
 *   npx tsx scripts/ingest/run.ts --tier=due                     # busy boards and expected results
 *   npx tsx scripts/ingest/run.ts --tier=district --shard=2/4     # a quarter of the districts
 *   npx tsx scripts/ingest/run.ts --source=nic:bihar/patna --dry-run
 *
 * Env: DATABASE_URL + APP_URL + CRON_SECRET (direct) or INGEST_API_URL + INGEST_SECRET (http),
 *      CLAUDE_CODE_OAUTH_TOKEN (Claude agents) or GEMINI_API_KEY / GROQ_API_KEY,
 *      INGEST_MAX_LLM_CALLS (default 120 per process), INGEST_MAX_PAGES (default 2),
 *      INGEST_MAX_AGE_DAYS (default 45), INGEST_MAX_NEW_PER_SOURCE (default 15).
 * Admin → Content bot settings (read from /api/cron/ingest/config) override the env:
 * master switch + tier switches (scheduled runs only), source on/off, custom sources,
 * limits and the Gemini model.
 * --dry-run: posts nothing (still reads the admin settings when the API is configured).
 * --scheduled (or INGEST_SCHEDULED=true): honour the admin pause / tier switches.
 */
import "./env" // must stay first: loads .env before other modules read process.env
import { followAlertsTask } from "../agents/follow-alerts"
import { isStartedDirectly } from "../agents/standalone"
import { DatabaseWindow, runTasks } from "../agents/task"
import { engineName } from "./engine"
import { noticesTask, type NoticeOrder } from "./notices"
import { revalidateSite } from "./site"
import { TIERS, type Tier } from "./sources"
import { directTransport, httpTransport, wantsDirect, type IngestTransport } from "./transport"

export function parseArgs(argv: string[]): NoticeOrder {
  const get = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=")
  const shard = get("shard")?.match(/^(\d+)\/(\d+)$/)
  const tier = get("tier") as Tier | undefined
  if (tier && !TIERS.includes(tier)) throw new Error(`unknown --tier=${tier}`)
  const source = get("source")
  return {
    label: source ?? `${tier ?? "all"}${shard ? `-${shard[1]}of${shard[2]}` : ""}`,
    tier,
    shard: shard ? { k: Number(shard[1]), n: Number(shard[2]) } : undefined,
    source,
    isDryRun: argv.includes("--dry-run"),
    limit: get("limit") ? Number(get("limit")) : undefined,
    maxPages: get("max-pages") ? Number(get("max-pages")) : undefined,
    scheduled: argv.includes("--scheduled") || process.env.INGEST_SCHEDULED === "true",
    trustsMemory: tier === "due",
    canWait: tier === "due",
  }
}

// ─── API client ─────────────────────────────────────────────────────

let API = (process.env.INGEST_API_URL || "").replace(/\/+$/, "")
const SECRET = process.env.INGEST_SECRET || ""

const bareHost = (h: string) => h.toLowerCase().replace(/^www\./, "")

/**
 * Follows the site's own redirects (e.g. chayanjobs.com → www.chayanjobs.com)
 * once, up front. fetch() drops the Authorization header when a redirect
 * changes the host, so every later call must go straight to the final address.
 * Only http→https and apex↔www hops are followed - the secret never leaves the site.
 */
export async function resolveApiBase(base: string, fetchFn: typeof fetch = fetch): Promise<string> {
  let url = base.replace(/\/+$/, "")
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetchFn(`${url}/api/cron/ingest/config`, { redirect: "manual", signal: AbortSignal.timeout(30_000) })
    const location = res.headers.get("location")
    if (res.status < 300 || res.status >= 400 || !location) return url
    const from = new URL(url)
    const to = new URL(location, `${url}/`)
    if (bareHost(to.hostname) !== bareHost(from.hostname)) {
      throw new Error(`${url} redirects to another site (${to.origin}) - set INGEST_API_URL / APP_URL to the real site address`)
    }
    url = `${to.origin}${from.pathname.replace(/\/+$/, "")}`
  }
  return url
}

async function api<T>(method: "GET" | "POST", route: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}/api/cron/ingest${route}`, {
    method,
    headers: { authorization: `Bearer ${SECRET}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "error", // a redirect here would silently drop the secret - resolveApiBase() handles them
    signal: AbortSignal.timeout(90_000),
  })
  const json = (await res.json().catch(() => ({}))) as T & { success?: boolean; error?: string }
  if (res.status === 401) {
    throw new Error(
      `${route || "/"} → HTTP 401: the site rejected INGEST_SECRET. The GitHub secret ` +
        `(INGEST_SECRET, or DEV_INGEST_SECRET for target=dev) must be exactly the same as INGEST_SECRET in ` +
        `Vercel for that environment - and Vercel must be redeployed after changing it.`,
    )
  }
  if (res.status === 500 && json.error?.includes("not configured")) {
    throw new Error(`${route || "/"} → ${json.error} on the site: add INGEST_SECRET in Vercel and redeploy.`)
  }
  if (!res.ok || json.success === false) throw new Error(`${route || "/"} → HTTP ${res.status}: ${json.error ?? "error"}`)
  return json
}

async function siteTransport(isDryRun: boolean, log: (message: string) => void): Promise<IngestTransport | null> {
  if (!isDryRun && (!API || !SECRET)) {
    throw new Error(
      `Missing ${[!API && "INGEST_API_URL", !SECRET && "INGEST_SECRET"].filter(Boolean).join(" and ")}. ` +
        `Add them to .env (e.g. INGEST_API_URL="http://127.0.0.1:3000") or pass --dry-run.`,
    )
  }
  if (API) {
    const resolved = await resolveApiBase(API).catch((e) => {
      if (!isDryRun) throw e
      log(`  (site not reachable: ${e instanceof Error ? e.message : e})`)
      return API
    })
    if (resolved !== API) log(`Note: ${API} redirects to ${resolved} - using that. Set APP_URL to ${resolved} to skip the redirect.`)
    API = resolved
  }
  return API && SECRET ? httpTransport(api) : null
}

async function main() {
  const order = parseArgs(process.argv.slice(2))
  const log = (message: string) => console.log(message)
  const transport = wantsDirect() ? await directTransport() : await siteTransport(order.isDryRun, log)
  log(`Target: ${order.isDryRun ? "(dry run - nothing is sent)" : transport?.mode === "direct" ? "database (direct)" : API} | reader: ${engineName()}`)
  const database = transport?.mode === "direct" ? new DatabaseWindow() : new DatabaseWindow(async () => {})
  const { changes, failures } = await runTasks([noticesTask(order, { transport, database, log })], { log, isDryRun: order.isDryRun, database })
  await revalidateSite(changes, log)
  if (transport?.mode === "direct" && changes.length) {
    const alerts = await runTasks([followAlertsTask({ isDaily: false })], { log, isDryRun: order.isDryRun, database })
    for (const [task, problem] of alerts.failures) failures.set(task, problem)
  }
  log(`Database: ${database.openings} opening(s), ${database.seconds} s`)
  if (failures.size) process.exitCode = 1
}

if (isStartedDirectly(import.meta.url)) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
