"use client"

import { useMemo, useState } from "react"
import { Bot, Check, ChevronDown, Columns2, ExternalLink, History, Loader2, Pencil, RotateCcw, Rows3, ShieldCheck, Sparkles, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { AGENT_BY_ID } from "@/lib/seo-agent/registry"
import type { FaqItem } from "@/lib/seo/types"
import type { ChangeSet, CheckResult } from "@/lib/seo-agent/types"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { ago, n, pct, typeLabel } from "../shared"
import { AP_BASE, inrSmall, useAp, useProposal, type ProposalDetailResponse } from "./data"
import { AiAnswerPreview, DiffView, FIELD_LABEL, fieldDiffs, htmlToText, SerpPreview } from "./DiffView"
import { AP_PORTAL, AgentBadge, Button, CheckMark, DeltaChip, ErrorNote, Kbd, Notice, OutcomeBadge, PathLink, RiskBadge, Segmented, StatusPill, SubHead, Tag } from "./ui"

/** Right-hand pane of the inbox (and the history drawer): everything needed to decide on one change. */

export const REJECT_REASONS = ["Inaccurate", "Off-brand tone", "Too generic", "Keyword-stuffed", "Not better than now", "Wrong page"]

export interface DecisionHandlers {
  onApprove: (id: string) => void
  onReject: (id: string, reason?: string) => void
  onSkip?: () => void
  onRevert?: (id: string) => void
  busy?: boolean
}

export function ProposalDetail({ id, handlers, rejectOpen, setRejectOpen, editing, setEditing }: { id: string; handlers: DecisionHandlers; rejectOpen: boolean; setRejectOpen: (v: boolean) => void; editing: boolean; setEditing: (v: boolean) => void }) {
  const q = useProposal(id)
  const [mode, setMode] = useState<"split" | "inline">("split")
  const [preview, setPreview] = useState<"diff" | "serp" | "ai">("diff")
  if (q.isLoading) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-32" />
        <Skeleton className="h-48" />
      </div>
    )
  }
  if (q.error) return <div className="p-5"><ErrorNote error={q.error} /></div>
  if (!q.data) return null
  const { proposal: p, page, queries, others } = q.data
  const decidable = p.status === "PENDING" || p.status === "BLOCKED"
  const ungrounded = ungroundedTerms(p.checks)
  const hasMeta = !!(p.after.seo && ("metaTitle" in p.after.seo || "metaDescription" in p.after.seo))
  const hasAnswer = !!(p.after.seo && "tldr" in p.after.seo)
  const def = AGENT_BY_ID[p.agent]

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <header className="border-b border-rule px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <AgentBadge id={p.agent} />
          <span className="text-[12.5px] text-muted-foreground">{typeLabel(p.entityType)}</span>
          <RiskBadge risk={p.risk} />
          <StatusPill status={p.status} auto={p.autoApplied} />
          <span className="ml-auto text-[12.5px] text-muted-foreground">{ago(p.createdAt)}</span>
        </div>
        <h3 className="mt-2 text-[20px] font-semibold leading-snug text-foreground">{p.title}</h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
          <PathLink path={p.path} className="text-[13.5px]" />
          <DeltaChip before={p.seoBefore} after={p.seoAfter} label="SEO" />
          <DeltaChip before={p.aiBefore} after={p.aiAfter} label="AI" />
        </div>
        {p.task.reasons.length > 0 && (
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[13.5px] text-muted-foreground">
            <span className="font-mono">Why this page:</span>
            {p.task.reasons.slice(0, 4).map((r) => (
              <Tag key={r}>{r}</Tag>
            ))}
          </p>
        )}
      </header>

      {/* Body */}
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4 sm:px-5">
        {editing ? (
          <EditForm p={p} onDone={() => setEditing(false)} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Segmented
                label="Preview"
                value={preview}
                onChange={setPreview}
                options={[
                  { value: "diff", label: "Changes" },
                  ...(hasMeta ? [{ value: "serp" as const, label: "Google preview" }] : []),
                  ...(hasAnswer ? [{ value: "ai" as const, label: "AI answer" }] : []),
                ]}
              />
              {preview === "diff" && (
                <div className="inline-flex border border-rule" role="radiogroup" aria-label="Diff layout">
                  <IconToggle active={mode === "split"} onClick={() => setMode("split")} label="Side by side">
                    <Columns2 className="h-4 w-4" />
                  </IconToggle>
                  <IconToggle active={mode === "inline"} onClick={() => setMode("inline")} label="Inline">
                    <Rows3 className="h-4 w-4" />
                  </IconToggle>
                </div>
              )}
            </div>
            {preview === "diff" && <Diffs p={p} mode={mode} flags={ungrounded} />}
            {preview === "serp" && (
              <div className="grid gap-3 lg:grid-cols-2">
                <SerpPreview label="Now" path={p.path} title={p.before.view.metaTitle ?? p.title} description={p.before.view.metaDescription ?? ""} />
                <SerpPreview label="Proposed" path={p.path} title={p.after.seo?.metaTitle ?? p.before.view.metaTitle ?? p.title} description={p.after.seo?.metaDescription ?? p.before.view.metaDescription ?? ""} />
              </div>
            )}
            {preview === "ai" && (
              <div className="grid gap-3 lg:grid-cols-2">
                <AiAnswerPreview label="Now" path={p.path} answer={p.before.view.tldr ?? ""} />
                <AiAnswerPreview label="Proposed" path={p.path} answer={p.after.seo?.tldr ?? ""} />
              </div>
            )}
          </>
        )}

        <ChecksPanel checks={p.checks} />

        {p.critic && (
          <section>
            <SubHead aside={p.critic.pass ? "passed" : "rejected"}>
              <span className="inline-flex items-center gap-1.5">
                <Bot className="h-3.5 w-3.5" /> AI reviewer
              </span>
            </SubHead>
            <div className="grid grid-cols-2 gap-px border border-rule bg-rule sm:grid-cols-4">
              {(Object.entries(p.critic.scores) as [string, number][]).map(([k, v]) => (
                <div key={k} className="bg-background px-3 py-2">
                  <p className="text-[12px] capitalize text-muted-foreground">{k}</p>
                  <p className={cn("text-[17px] font-semibold tabular-nums", v < 6 && "text-ap-bad")}>
                    {v}
                    <span className="text-[12.5px] text-muted-foreground">/10</span>
                  </p>
                </div>
              ))}
            </div>
            {p.critic.reasons.length > 0 && (
              <ul className="mt-2 space-y-1 text-[14.5px] text-muted-foreground">
                {p.critic.reasons.map((r, i) => (
                  <li key={i}>· {r}</li>
                ))}
              </ul>
            )}
          </section>
        )}

        {p.status === "APPLIED" || p.status === "REVERTED" ? <OutcomePanel p={p} /> : null}

        {page && (page.gscImpressions > 0 || page.views7d > 0) && (
          <section>
            <SubHead aside="last 28 days">Search context</SubHead>
            <div className="grid grid-cols-2 gap-px border border-rule bg-rule sm:grid-cols-4">
              {[
                ["Impressions", n(page.gscImpressions)],
                ["Clicks", n(page.gscClicks)],
                ["CTR", page.gscCtr === null ? "-" : pct(page.gscCtr, 1)],
                ["Position", page.gscPosition === null ? "-" : page.gscPosition.toFixed(1)],
              ].map(([k, v]) => (
                <div key={k} className="bg-background px-3 py-2">
                  <p className="text-[12px] text-muted-foreground">{k}</p>
                  <p className="text-[16px] font-semibold tabular-nums">{v}</p>
                </div>
              ))}
            </div>
            {queries.length > 0 && (
              <ul className="mt-2 divide-y divide-rule border-b border-rule">
                {queries.map((x) => (
                  <li key={x.query} className="flex items-center justify-between gap-3 py-1.5 text-[14.5px]">
                    <span className="truncate">{x.query}</span>
                    <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
                      {n(x.impressions)} impr · pos {x.position.toFixed(1)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section>
          <SubHead>Details</SubHead>
          <dl className="grid grid-cols-2 gap-y-1 text-[13.5px] sm:grid-cols-4">
            <dt className="text-muted-foreground">Model</dt>
            <dd className="truncate">{p.model ?? (def.usesLlm ? "-" : "none (rules)")}</dd>
            <dt className="text-muted-foreground">Prompt</dt>
            <dd>{p.promptVersion ?? "-"}</dd>
            <dt className="text-muted-foreground">Tokens</dt>
            <dd className="tabular-nums">
              {n(p.tokensIn)} in · {n(p.tokensOut)} out
            </dd>
            <dt className="text-muted-foreground">Cost</dt>
            <dd className="tabular-nums">{inrSmall(p.costMicros / 1e6)}</dd>
          </dl>
          {others.length > 0 && (
            <p className="mt-3 flex flex-wrap items-center gap-2 text-[13.5px] text-muted-foreground">
              <History className="h-3.5 w-3.5" /> Other changes on this page:
              {others.map((o) => (
                <span key={o.id} className="inline-flex items-center gap-1">
                  <AgentBadge id={o.agent} compact />
                  <StatusPill status={o.status} />
                </span>
              ))}
            </p>
          )}
          {p.rejectReason && <Notice tone="alert">Rejected: {p.rejectReason}</Notice>}
        </section>
      </div>

      {/* Action bar */}
      {decidable && !editing && (
        <footer className="flex flex-wrap items-center gap-2 border-t border-rule bg-background px-4 py-3 sm:px-5">
          <Button onClick={() => handlers.onApprove(p.id)} disabled={handlers.busy || p.status === "BLOCKED"} title={p.status === "BLOCKED" ? "Edit it until the checks pass, then approve" : undefined}>
            {handlers.busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />} Approve
            <Kbd className="ml-2 border-background/40 bg-transparent text-background/80">A</Kbd>
          </Button>
          <Button variant="secondary" onClick={() => setEditing(true)} disabled={handlers.busy}>
            <Pencil className="mr-1.5 h-4 w-4" /> Edit
            <Kbd className="ml-2">E</Kbd>
          </Button>
          <Button variant="outline" onClick={() => setRejectOpen(true)} disabled={handlers.busy} className="">
            <X className="mr-1.5 h-4 w-4" /> Reject
            <Kbd className="ml-2">R</Kbd>
          </Button>
          {handlers.onSkip && (
            <Button variant="ghost" onClick={handlers.onSkip} className="ml-auto">
              Skip <Kbd className="ml-2">J</Kbd>
            </Button>
          )}
        </footer>
      )}
      {p.status === "APPLIED" && handlers.onRevert && (
        <footer className="flex items-center gap-2 border-t border-rule px-4 py-3 sm:px-5">
          <RevertButton id={p.id} onRevert={handlers.onRevert} />
          <span className="text-[13px] text-muted-foreground">Live since {ago(p.appliedAt)}{p.autoApplied ? " · applied by autopilot" : ""}</span>
        </footer>
      )}
      <RejectDialog open={rejectOpen} onClose={() => setRejectOpen(false)} onReject={(why) => handlers.onReject(p.id, why)} />
    </div>
  )
}

function IconToggle({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={active} aria-label={label} title={label} onClick={onClick} className={cn("inline-flex h-8 w-8 items-center justify-center transition-colors", active ? "bg-ap-accent text-ap-accent-fg" : "text-muted-foreground hover:text-foreground")}>
      {children}
    </button>
  )
}

function Diffs({ p, mode, flags }: { p: ProposalDetailResponse["proposal"]; mode: "split" | "inline"; flags: string[] }) {
  const diffs = useMemo(() => fieldDiffs(p.before, p.after), [p.before, p.after])
  if (!diffs.length) return <Notice>This proposal changes no fields.</Notice>
  return <DiffView diffs={diffs} mode={mode} flags={flags} />
}

/** Numbers and names the grounding check could not find on the page, to highlight in the draft. */
function ungroundedTerms(checks: CheckResult[]): string[] {
  const out: string[] = []
  for (const c of checks) {
    if ((c.id !== "grounding" && c.id !== "numbers") || c.status === "pass" || !c.detail) continue
    const m = c.detail.match(/:\s*(.+)$/)
    if (m) out.push(...m[1].split(/,\s*/).map((s) => s.replace(/^["“]|["”]$/g, "").trim()).filter((s) => s.length > 1))
  }
  return out.slice(0, 20)
}

export function ChecksPanel({ checks }: { checks: CheckResult[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const fails = checks.filter((c) => c.status === "fail").length
  const warns = checks.filter((c) => c.status === "warn").length
  return (
    <section>
      <SubHead aside={fails ? `${fails} failed` : warns ? `${warns} warning${warns > 1 ? "s" : ""}` : "all passed"}>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" /> Safety checks
        </span>
      </SubHead>
      <ul className="grid gap-px border border-rule bg-rule sm:grid-cols-2">
        {checks.map((c) => (
          <li key={c.id} className="bg-background">
            <button type="button" disabled={!c.detail} onClick={() => setOpen(open === c.id ? null : c.id)} className="flex w-full items-start gap-2 px-3 py-2 text-left disabled:cursor-default">
              <CheckMark status={c.status} />
              <span className="min-w-0 flex-1">
                <span className={cn("block text-[14.5px]", c.status === "fail" && "font-semibold text-ap-bad")}>{c.label}</span>
                {c.detail && (open === c.id || c.status !== "pass") && <span className="mt-0.5 block text-[13.5px] leading-snug text-muted-foreground">{c.detail}</span>}
              </span>
              {c.detail && c.status === "pass" && <ChevronDown className={cn("mt-0.5 h-3.5 w-3.5 text-muted-foreground transition-transform", open === c.id && "rotate-180")} />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function OutcomePanel({ p }: { p: ProposalDetailResponse["proposal"] }) {
  const b = p.baseline ?? {}
  const o = p.outcome ?? {}
  const rows: [string, string][] = [
    ["gscClicks", "Clicks"],
    ["gscImpressions", "Impressions"],
    ["gscCtr", "CTR"],
    ["gscPosition", "Position"],
    ["views7d", "Views (7 days)"],
    ["aiVisits7d", "AI visits (7 days)"],
    ["seoScore", "SEO score"],
    ["aiScore", "AI score"],
  ]
  const fmt = (k: string, v: number | string | null | undefined) => (v === null || v === undefined ? "-" : typeof v === "string" ? v : k === "gscCtr" ? pct(v, 1) : k === "gscPosition" ? v.toFixed(1) : n(v))
  return (
    <section>
      <SubHead aside={<OutcomeBadge label={p.outcomeLabel} measuring={p.status === "APPLIED" && !p.outcomeAt ? "measuring…" : null} />}>Outcome</SubHead>
      <table className="w-full text-[14px]">
        <thead>
          <tr className="text-muted-foreground">
            <th className="py-1 text-left font-normal">Metric</th>
            <th className="py-1 text-right font-normal">Before</th>
            <th className="py-1 text-right font-normal">After</th>
          </tr>
        </thead>
        <tbody>
          {rows
            .filter(([k]) => b[k] !== undefined || o[k] !== undefined)
            .map(([k, label]) => (
              <tr key={k} className="border-t border-rule">
                <td className="py-1.5">{label}</td>
                <td className="py-1.5 text-right tabular-nums">{fmt(k, b[k])}</td>
                <td className="py-1.5 text-right font-semibold tabular-nums">{p.outcomeAt ? fmt(k, o[k]) : "…"}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </section>
  )
}

export function RevertButton({ id, onRevert, size = "sm" }: { id: string; onRevert: (id: string) => void; size?: "sm" | "default" }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size={size} variant="outline" className="" onClick={() => setOpen(true)}>
        <RotateCcw className="mr-1.5 h-4 w-4" /> Revert
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={cn(AP_PORTAL, "max-w-md p-6")}>
          <DialogTitle className="font-bold tracking-[-0.01em] text-[22px]">Revert this change?</DialogTitle>
          <DialogDescription className="text-[15px]">The page goes back to exactly what it was before. The agent will not touch this page again during its cooldown, and the revert counts against its autopilot record.</DialogDescription>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                onRevert(id)
                setOpen(false)
              }}
            >
              Revert
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function RejectDialog({ open, onClose, onReject, count }: { open: boolean; onClose: () => void; onReject: (reason?: string) => void; count?: number }) {
  const [chips, setChips] = useState<string[]>([])
  const [note, setNote] = useState("")
  const submit = () => {
    const why = [...chips, note.trim()].filter(Boolean).join("; ")
    onReject(why || undefined)
    setChips([])
    setNote("")
    onClose()
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn(AP_PORTAL, "max-w-md p-6")} onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && submit()}>
        <DialogTitle className="font-bold tracking-[-0.01em] text-[22px]">{count && count > 1 ? `Reject ${count} proposals?` : "Reject this proposal?"}</DialogTitle>
        <DialogDescription className="text-[15px]">The reason teaches you which agent needs tuning. The page will not be drafted again during the reject cooldown.</DialogDescription>
        <div className="flex flex-wrap gap-1.5">
          {REJECT_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={chips.includes(r)}
              onClick={() => setChips((c) => (c.includes(r) ? c.filter((x) => x !== r) : [...c, r]))}
              className={cn("h-9 border px-3.5 text-[14px] font-semibold transition-colors", chips.includes(r) ? "border-brick bg-brick text-brick-ink" : "border-rule bg-background hover:border-rule-2 hover:bg-paper-2")}
            >
              {r}
            </button>
          ))}
        </div>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note" rows={2} maxLength={400} className="" />
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={submit}>
            Reject <Kbd className="ml-2 border-brick-ink/40 bg-transparent text-brick-ink/80">Ctrl ↵</Kbd>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Edit & approve ────────────────────────────────────────────────────────────

type SeoDraft = NonNullable<ChangeSet["seo"]>

function EditForm({ p, onDone }: { p: ProposalDetailResponse["proposal"]; onDone: () => void }) {
  const [seo, setSeo] = useState<SeoDraft>(() => structuredClone(p.after.seo ?? {}))
  const [content, setContent] = useState<Record<string, string>>(() => ({ ...(p.after.content ?? {}) }))
  const [result, setResult] = useState<{ passed: boolean; checks: CheckResult[] } | null>(null)
  const save = useAp<{ after: ChangeSet }, { passed: boolean; proposal: { checks: CheckResult[] } }>("patch", `${AP_BASE}/proposals/${p.id}`, (r) => (r.passed ? "Edit saved: every check passes" : "Edit saved, but some checks still fail"))
  const approve = useAp<{ decision: "approve" }>("post", `${AP_BASE}/proposals/${p.id}`, "Approved and live")

  const submit = (thenApprove: boolean) =>
    save.mutate(
      { after: { ...(Object.keys(seo).length ? { seo } : {}), ...(Object.keys(content).length ? { content } : {}) } },
      {
        onSuccess: (r) => {
          setResult({ passed: r.passed, checks: r.proposal.checks })
          if (thenApprove && r.passed) approve.mutate({ decision: "approve" }, { onSuccess: onDone })
        },
      }
    )

  const text = (k: keyof SeoDraft, max: number, rows = 1) => (
    <label key={k} className="block">
      <span className="mb-1 flex justify-between text-[13px] text-muted-foreground">
        {FIELD_LABEL[k]}
        <span className={cn("tabular-nums", String(seo[k] ?? "").length > max && "text-ap-bad")}>
          {String(seo[k] ?? "").length}/{max}
        </span>
      </span>
      {rows > 1 ? (
        <Textarea rows={rows} value={String(seo[k] ?? "")} onChange={(e) => setSeo({ ...seo, [k]: e.target.value })} className="text-[15px]" />
      ) : (
        <Input value={String(seo[k] ?? "")} onChange={(e) => setSeo({ ...seo, [k]: e.target.value })} className="text-[15px]" />
      )}
    </label>
  )

  return (
    <section className="space-y-4 border border-rule p-4">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-[17px] font-semibold">
          <Sparkles className="h-4 w-4" /> Edit the draft
        </h4>
        <span className="text-[12.5px] text-muted-foreground">Every check runs again on save</span>
      </div>
      {"metaTitle" in seo && text("metaTitle", 60)}
      {"metaDescription" in seo && text("metaDescription", 160, 3)}
      {"focusKeyword" in seo && text("focusKeyword", 60)}
      {"tldr" in seo && text("tldr", 320, 3)}
      {"faq" in seo && (
        <div className="space-y-2">
          <p className="text-[13px] text-muted-foreground">FAQ</p>
          {(seo.faq ?? []).map((f, i) => (
            <div key={i} className="space-y-1 border-l-2 border-rule pl-3">
              <Input value={f.q} onChange={(e) => setSeo({ ...seo, faq: (seo.faq ?? []).map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} className="text-[15px] font-semibold" aria-label={`Question ${i + 1}`} />
              <Textarea rows={2} value={f.a} onChange={(e) => setSeo({ ...seo, faq: (seo.faq ?? []).map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} className="text-[15px]" aria-label={`Answer ${i + 1}`} />
              <button type="button" className="text-[12.5px] text-muted-foreground hover:text-brick" onClick={() => setSeo({ ...seo, faq: (seo.faq ?? []).filter((_, j) => j !== i) as FaqItem[] })}>
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
      {"relatedLinks" in seo && (
        <div className="space-y-1">
          <p className="text-[13px] text-muted-foreground">Related links (remove the ones that don't fit)</p>
          {(seo.relatedLinks ?? []).map((l, i) => (
            <div key={l.path} className="flex items-center justify-between gap-2 border-b border-rule py-1 text-[14.5px]">
              <span className="min-w-0 truncate">
                {l.title} <span className="text-[12.5px] text-muted-foreground">{l.path}</span>
              </span>
              <button type="button" aria-label={`Remove ${l.title}`} onClick={() => setSeo({ ...seo, relatedLinks: (seo.relatedLinks ?? []).filter((_, j) => j !== i) })} className="text-muted-foreground hover:text-brick">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      {Object.keys(content).map((k) => (
        <label key={k} className="block">
          <span className="mb-1 flex justify-between text-[13px] text-muted-foreground">
            {FIELD_LABEL[k] ?? k} (HTML)
            <span className="tabular-nums">{htmlToText(content[k]).length} chars of text</span>
          </span>
          <Textarea rows={14} value={content[k]} onChange={(e) => setContent({ ...content, [k]: e.target.value })} className="text-[14px]" />
        </label>
      ))}
      {result && (
        <Notice tone={result.passed ? "info" : "alert"}>
          {result.passed ? "Every check passes." : `Still failing: ${result.checks.filter((c) => c.status === "fail").map((c) => c.label).join(", ")}`}
        </Notice>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => submit(true)} disabled={save.isPending || approve.isPending}>
          {save.isPending || approve.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />} Save & approve
        </Button>
        <Button variant="secondary" onClick={() => submit(false)} disabled={save.isPending}>
          Save draft
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <a href={p.path} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 self-center text-[13px] text-muted-foreground hover:text-foreground">
          Open page <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </section>
  )
}
