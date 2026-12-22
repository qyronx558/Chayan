import { after } from "next/server"
import { dispatchWorkflow } from "@/lib/ingest/dispatch"

/** GitHub workflow of the chayanjobs-semantic repository that rebuilds the search index. */
const INDEX_WORKFLOW_FILE = "index.yml"
const DEFAULT_REPO = "qyronx558/chayanjobs-semantic"

let isScheduled = false

/**
 * Starts the index workflow after the response is sent. Changes made before it starts share one run.
 * Outside a request (scripts, tests) it is skipped - the site is told through /api/cron/revalidate.
 */
export function scheduleSearchIndexRefresh(): void {
  const token = process.env.SEMANTIC_INDEX_GITHUB_TOKEN?.trim()
  if (!token || isScheduled) return
  try {
    after(() => startIndexWorkflow(token))
    isScheduled = true
  } catch {
    // no request scope
  }
}

async function startIndexWorkflow(token: string): Promise<void> {
  isScheduled = false
  const repo = process.env.SEMANTIC_INDEX_GITHUB_REPO?.trim() || DEFAULT_REPO
  const started = await dispatchWorkflow({ token, repo, ref: "main" }, {}, fetch, INDEX_WORKFLOW_FILE)
  if (!started.ok) console.error(`[search-index-refresh] Could not start ${INDEX_WORKFLOW_FILE} in ${repo}: ${started.error}`)
}
