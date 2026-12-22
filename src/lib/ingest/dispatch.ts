import { logAndReturn } from "@/lib/log-fallback"
/** "Run now": start the content-ingest GitHub workflow (no server imports - unit-testable). */

/** GitHub workflow that runs the bot. */
export const WORKFLOW_FILE = "content-ingest.yml"

/** GitHub workflow that syncs private job feeds. */
export const FEEDS_WORKFLOW_FILE = "private-job-feeds.yml"

export interface DispatchConfig {
  token: string
  repo: string
  ref: string
  target: "dev" | "production"
}

/**
 * "Run now" needs a GitHub token that may start the content-ingest workflow
 * (fine-grained PAT, repository access to this repo, permission Actions: read & write).
 */
export function dispatchConfig(env: Record<string, string | undefined> = process.env): DispatchConfig | null {
  const token = env.INGEST_GITHUB_TOKEN?.trim()
  const repo = env.INGEST_GITHUB_REPO?.trim() || "qyronx558/Chayan"
  if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return null
  const explicit = env.INGEST_DISPATCH_TARGET
  const target = explicit === "dev" || explicit === "production" ? explicit : env.NEXT_PUBLIC_APP_ENV === "production" ? "production" : "dev"
  return { token, repo, ref: env.INGEST_GITHUB_REF?.trim() || "main", target }
}

export function githubHeaders(token: string): Record<string, string> {
  return {
    accept: "application/vnd.github+json",
    authorization: `Bearer ${token}`,
    "x-github-api-version": "2022-11-28",
    "user-agent": "ChayanJobs-admin",
  }
}

/** Starts a workflow (content-ingest.yml by default) with the given inputs. GitHub answers 204 on success. */
export async function dispatchWorkflow(
  cfg: Omit<DispatchConfig, "target">,
  inputs: Record<string, string>,
  fetchFn: typeof fetch = fetch,
  workflowFile: string = WORKFLOW_FILE,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetchFn(`https://api.github.com/repos/${cfg.repo}/actions/workflows/${workflowFile}/dispatches`, {
    method: "POST",
    headers: { ...githubHeaders(cfg.token), "content-type": "application/json" },
    body: JSON.stringify({ ref: cfg.ref, inputs }),
    signal: AbortSignal.timeout(15_000),
  }).catch(logAndReturn("ingest/dispatch", null))
  if (res?.status === 204) return { ok: true }
  if (!res) return { ok: false, error: "Could not reach GitHub" }
  const why: Record<number, string> = {
    401: " (the token is invalid or expired - create a new one)",
    403: " (the token lacks Actions: Read and write)",
    404: " (workflow not found on that branch, or the token cannot see the repository)",
    422: ` (the workflow on '${cfg.ref}' does not accept these inputs - merge the latest workflow file)`,
  }
  return { ok: false, error: `GitHub answered HTTP ${res.status}${why[res.status] ?? ""}` }
}

/** Precise schedule slots (called by an external cron, see /api/cron/ingest/trigger). */
export const SCHEDULE_SLOTS = {
  /** central + state boards - every 6 hours */
  frequent: { tier: "frequent" },
  /** all district portals - daily 06:00 IST */
  district: { tier: "district" },
} as const
export type ScheduleSlot = keyof typeof SCHEDULE_SLOTS

export function scheduledInputs(slot: ScheduleSlot, target: "dev" | "production"): Record<string, string> {
  return { target, tier: SCHEDULE_SLOTS[slot].tier, source: "", dry_run: "false", scheduled: "true" }
}

export interface WorkflowRun {
  id: number
  status: string
  conclusion: string | null
  event: string
  createdAt: string
  updatedAt: string
  url: string
  title: string
}

interface GhRun {
  id: number
  status: string
  conclusion: string | null
  event: string
  created_at: string
  updated_at: string
  html_url: string
  display_title?: string
  path?: string
}

function toRun(r: GhRun): WorkflowRun {
  return {
    id: r.id,
    status: r.status,
    conclusion: r.conclusion,
    event: r.event,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    url: r.html_url,
    title: r.display_title ?? "",
  }
}

/** Latest runs of one workflow (scheduled + manual). */
export async function listWorkflowRuns(
  cfg: DispatchConfig,
  workflowFile: string,
  fetchFn: typeof fetch = fetch,
  perPage = 15,
): Promise<{ ok: true; runs: WorkflowRun[] } | { ok: false; error: string }> {
  const res = await fetchFn(`https://api.github.com/repos/${cfg.repo}/actions/workflows/${workflowFile}/runs?per_page=${perPage}`, {
    headers: githubHeaders(cfg.token),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(logAndReturn("ingest/dispatch", null))
  if (!res) return { ok: false, error: "Could not reach GitHub" }
  if (!res.ok) return { ok: false, error: `GitHub answered HTTP ${res.status} - check the token's repository access and Actions permission` }
  const json = (await res.json().catch(() => ({}))) as { workflow_runs?: GhRun[] }
  return { ok: true, runs: (json.workflow_runs ?? []).map(toRun) }
}

/** Cancels a queued or running run, only if it belongs to the given workflow. */
export async function cancelWorkflowRun(
  cfg: DispatchConfig,
  workflowFile: string,
  runId: number,
  fetchFn: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; error: string; status?: number }> {
  const base = `https://api.github.com/repos/${cfg.repo}/actions/runs/${runId}`
  const lookup = await fetchFn(base, { headers: githubHeaders(cfg.token), cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(logAndReturn("ingest/dispatch", null))
  if (!lookup) return { ok: false, error: "Could not reach GitHub" }
  if (lookup.status === 404) return { ok: false, error: "Run not found", status: 404 }
  if (!lookup.ok) return { ok: false, error: `GitHub answered HTTP ${lookup.status}` }
  const run = (await lookup.json().catch(() => null)) as GhRun | null
  if (!run?.path?.endsWith(`/${workflowFile}`)) return { ok: false, error: "That run belongs to another workflow", status: 400 }
  if (run.status === "completed") return { ok: false, error: "That run has already finished", status: 409 }
  const res = await fetchFn(`${base}/cancel`, { method: "POST", headers: githubHeaders(cfg.token), signal: AbortSignal.timeout(10_000) }).catch(logAndReturn("ingest/dispatch", null))
  if (!res) return { ok: false, error: "Could not reach GitHub" }
  if (res.status === 202) return { ok: true }
  if (res.status === 409) return { ok: false, error: "That run can no longer be cancelled", status: 409 }
  return { ok: false, error: `GitHub answered HTTP ${res.status}${res.status === 403 ? " (the token lacks Actions: Read and write)" : ""}` }
}
