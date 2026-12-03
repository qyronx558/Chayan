import { describe, expect, it, vi } from "vitest"
import { cancelWorkflowRun, dispatchWorkflow, FEEDS_WORKFLOW_FILE, listWorkflowRuns, type DispatchConfig } from "@/lib/ingest/dispatch"

const cfg: DispatchConfig = { token: "t", repo: "o/r", ref: "main", target: "production" }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })

describe("dispatchWorkflow", () => {
  it("targets the given workflow file", async () => {
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    expect(await dispatchWorkflow(cfg, { manual: "true" }, f as unknown as typeof fetch, FEEDS_WORKFLOW_FILE)).toEqual({ ok: true })
    expect(f.mock.calls[0][0]).toBe("https://api.github.com/repos/o/r/actions/workflows/private-job-feeds.yml/dispatches")
  })

  it("defaults to content-ingest.yml", async () => {
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    await dispatchWorkflow(cfg, {}, f as unknown as typeof fetch)
    expect(f.mock.calls[0][0]).toContain("/workflows/content-ingest.yml/dispatches")
  })
})

describe("listWorkflowRuns", () => {
  it("maps GitHub runs", async () => {
    const f = vi.fn().mockResolvedValue(
      json({ workflow_runs: [{ id: 7, status: "in_progress", conclusion: null, event: "workflow_dispatch", created_at: "a", updated_at: "b", html_url: "u" }] })
    )
    const r = await listWorkflowRuns(cfg, FEEDS_WORKFLOW_FILE, f as unknown as typeof fetch)
    expect(r).toEqual({ ok: true, runs: [{ id: 7, status: "in_progress", conclusion: null, event: "workflow_dispatch", createdAt: "a", updatedAt: "b", url: "u", title: "" }] })
  })

  it("reports HTTP errors", async () => {
    const f = vi.fn().mockResolvedValue(json({}, 401))
    const r = await listWorkflowRuns(cfg, FEEDS_WORKFLOW_FILE, f as unknown as typeof fetch)
    expect(r.ok).toBe(false)
  })
})

describe("cancelWorkflowRun", () => {
  it("cancels a running run of the same workflow", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({ id: 9, status: "in_progress", path: ".github/workflows/private-job-feeds.yml" }))
      .mockResolvedValueOnce(new Response(null, { status: 202 }))
    expect(await cancelWorkflowRun(cfg, FEEDS_WORKFLOW_FILE, 9, f as unknown as typeof fetch)).toEqual({ ok: true })
    expect(f.mock.calls[1][0]).toBe("https://api.github.com/repos/o/r/actions/runs/9/cancel")
  })

  it("refuses runs of another workflow", async () => {
    const f = vi.fn().mockResolvedValueOnce(json({ id: 9, status: "in_progress", path: ".github/workflows/ci.yml" }))
    const r = await cancelWorkflowRun(cfg, FEEDS_WORKFLOW_FILE, 9, f as unknown as typeof fetch)
    expect(r).toMatchObject({ ok: false, status: 400 })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it("refuses finished runs", async () => {
    const f = vi.fn().mockResolvedValueOnce(json({ id: 9, status: "completed", path: ".github/workflows/private-job-feeds.yml" }))
    expect(await cancelWorkflowRun(cfg, FEEDS_WORKFLOW_FILE, 9, f as unknown as typeof fetch)).toMatchObject({ ok: false, status: 409 })
  })
})
