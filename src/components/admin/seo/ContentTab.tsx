"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ArrowRight, CornerDownRight, EyeOff, Link2, Loader2, RefreshCw, Trash2 } from "lucide-react"
import { fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { ago, Empty, ErrorNote, n, PathLink, Section, SEO_KEY, SubHead, Tag, typeLabel, useSeoAction } from "./shared"

interface FreshRow {
  id: string
  entityType: string
  entityId: string
  path: string
  title: string
  views7d: number
  gscImpressions: number
  contentAt: string | null
  suggestedRedirect?: string | null
}

interface ContentResponse {
  expired: FreshRow[]
  stale: FreshRow[]
  chainGaps: { id: string; kind: string; title: string; slug: string; jobId: string | null; jobTitle: string | null; jobSlug: string | null; sim: number | null; suggest: boolean }[]
}

interface RedirectsResponse {
  active: { id: string; fromPath: string; toPath: string | null; hits: number; lastHitAt: string | null; source: string }[]
  missing: { id: string; fromPath: string; hits: number; lastHitAt: string | null; suggestion: string | null; sim: number | null }[]
}

type Item = { entityType: string; entityId: string }

/** A queue counter at the top of the desk; jumps to its list. */
function QueueCount({ href, label, value, note }: { href: string; label: string; value: number | undefined; note: string }) {
  return (
    <a href={href} className="group block bg-background px-4 py-3.5 transition-colors hover:bg-paper-2/60 sm:px-5">
      <p className="font-mono text-[12px] text-muted-foreground">{label}</p>
      <p className={cn("mt-1 font-display text-[30px] font-bold leading-none tabular-nums", value ? "text-brick" : "text-foreground")}>{value === undefined ? "–" : n(value)}</p>
      <p className="mt-1.5 flex items-center gap-1 font-mono text-[11.5px] text-muted-foreground group-hover:text-foreground">
        {note} <ArrowRight className="h-3 w-3" aria-hidden />
      </p>
    </a>
  )
}

export function ContentTab({ onOpen }: { onOpen: (type: string, id: string) => void }) {
  const c = useQuery({ queryKey: [...SEO_KEY, "content"], queryFn: () => fetcher<ContentResponse>("/api/admin/seo/content") })
  const r = useQuery({ queryKey: [...SEO_KEY, "redirects"], queryFn: () => fetcher<RedirectsResponse>("/api/admin/seo/redirects") })
  const bulk = useSeoAction<{ action: string; items: Item[] }, { done?: number; refreshed?: number }>("post", "/api/admin/seo/bulk", (x) => `Done: ${x.done ?? x.refreshed ?? 0} page(s).`)
  const link = useSeoAction<{ kind: string; id: string; jobId: string }>("post", "/api/admin/seo/link", "Linked to the job.")
  const redirect = useSeoAction<{ fromPath: string; toPath: string }>("post", "/api/admin/seo/redirects", "Redirect saved.")
  const delRedirect = useSeoAction<{ id: string }>("delete", (b) => `/api/admin/seo/redirects?id=${encodeURIComponent(b.id)}`, "Removed.")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")

  const one = (x: FreshRow): Item[] => [{ entityType: x.entityType, entityId: x.entityId }]

  return (
    <div className="space-y-5">
      {/* Queue index */}
      <div className="grid gap-px border border-rule border-t-2 border-t-foreground bg-rule sm:grid-cols-2 lg:grid-cols-4">
        <QueueCount href="#queue-expired" label="Closed, still in Google" value={c.data?.expired.length} note="Redirect or hide" />
        <QueueCount href="#queue-stale" label="Read but out of date" value={c.data?.stale.length} note="Refresh" />
        <QueueCount href="#queue-chain" label="Not linked to their job" value={c.data?.chainGaps.length} note="Link up" />
        <QueueCount href="#queue-404" label="Broken links hit" value={r.data?.missing.length} note="Redirect" />
      </div>

      {c.isError ? (
        <ErrorNote error={c.error} />
      ) : !c.data ? (
        <Skeleton className="h-96" />
      ) : (
        <>
          <Section
            id="queue-expired"
            title="Closed but still in Google"
            description="The last date has passed. Send readers to the result or admit card, or hide the page, so search traffic lands somewhere useful."
            actions={
              c.data.expired.some((x) => !x.suggestedRedirect) && (
                <Button size="sm" variant="outline" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "noindex", items: c.data!.expired.filter((x) => !x.suggestedRedirect).map((x) => one(x)[0]) })}>
                  <EyeOff className="mr-1.5 h-4 w-4" /> Hide all without a follow-up
                </Button>
              )
            }
          >
            {c.data.expired.length === 0 ? (
              <Empty>Nothing closed is still indexed.</Empty>
            ) : (
              <ul className="divide-y divide-rule border-t border-rule">
                {c.data.expired.map((x) => (
                  <li key={x.id} className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between">
                    <button type="button" className="min-w-0 text-left" onClick={() => onOpen(x.entityType, x.entityId)}>
                      <span className="block truncate text-[14.5px] font-medium text-foreground hover:underline hover:underline-offset-4">{x.title}</span>
                      <span className="font-mono text-[11.5px] text-muted-foreground">
                        {typeLabel(x.entityType)} · {n(x.views7d)} views · {n(x.gscImpressions)} Google impressions
                      </span>
                      {x.suggestedRedirect && (
                        <span className="mt-1 flex items-center gap-1 font-mono text-[11.5px] text-foreground">
                          <CornerDownRight className="h-3 w-3" aria-hidden /> Follow-up page: {x.suggestedRedirect}
                        </span>
                      )}
                    </button>
                    <span className="flex shrink-0 gap-2">
                      {x.suggestedRedirect && (
                        <Button size="sm" disabled={redirect.isPending} onClick={() => redirect.mutate({ fromPath: x.path, toPath: x.suggestedRedirect! })}>
                          Redirect there
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "noindex", items: one(x) })}>
                        <EyeOff className="mr-1.5 h-4 w-4" /> Hide
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <div className="grid gap-5 lg:grid-cols-2">
            <Section
              id="queue-stale"
              title="Read but out of date"
              description="Visited this week, unchanged for 30+ days. Update the facts if anything changed, then refresh: new date, rebuilt page, search engines told."
              actions={
                c.data.stale.length > 0 && (
                  <Button size="sm" variant="outline" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "refresh", items: c.data!.stale.map((x) => one(x)[0]) })}>
                    {bulk.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />}
                    Refresh all
                  </Button>
                )
              }
            >
              {c.data.stale.length === 0 ? (
                <Empty>Everything people read is fresh.</Empty>
              ) : (
                <ul className="divide-y divide-rule border-t border-rule">
                  {c.data.stale.map((x) => (
                    <li key={x.id} className="flex items-center justify-between gap-3 py-2.5">
                      <button type="button" className="min-w-0 text-left" onClick={() => onOpen(x.entityType, x.entityId)}>
                        <span className="block truncate text-[14px] font-medium text-foreground hover:underline hover:underline-offset-4">{x.title}</span>
                        <span className="font-mono text-[11.5px] text-muted-foreground">
                          {n(x.views7d)} views · updated {ago(x.contentAt)}
                        </span>
                      </button>
                      <Button size="sm" variant="ghost" aria-label={`Refresh ${x.title}`} className="w-10 shrink-0 px-0" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "refresh", items: one(x) })}>
                        <RefreshCw className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section id="queue-chain" title="Not linked to their job" description="Results, admit cards, answer keys and syllabus pages missing the link back to their job. The chain is what Google and readers follow.">
              {c.data.chainGaps.length === 0 ? (
                <Empty>Every page is linked to its job.</Empty>
              ) : (
                <ul className="divide-y divide-rule border-t border-rule">
                  {c.data.chainGaps.map((g) => (
                    <li key={g.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <Tag>{typeLabel(g.kind)}</Tag>
                          <span className="truncate text-[14px] font-medium text-foreground">{g.title}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 font-mono text-[11.5px] text-muted-foreground">
                          <CornerDownRight className="h-3 w-3 shrink-0" aria-hidden />
                          {g.jobTitle ? (
                            <span className="truncate">
                              {g.jobTitle} <span className={g.suggest ? "text-foreground" : ""}>· {Math.round((g.sim ?? 0) * 100)}% match</span>
                            </span>
                          ) : (
                            "No job from this department"
                          )}
                        </span>
                      </span>
                      {g.jobId && (
                        <Button
                          size="sm"
                          variant={g.suggest ? "outline" : "ghost"}
                          className="shrink-0"
                          disabled={link.isPending || !g.suggest}
                          onClick={() => link.mutate({ kind: g.kind, id: g.id, jobId: g.jobId! })}
                          title={g.suggest ? "Link to this job" : "Match too weak or a different year: link it from the content editor instead"}
                        >
                          <Link2 className="mr-1.5 h-4 w-4" /> Link
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </>
      )}

      <Section id="queue-404" title="Redirects and broken links" description="Missing pages that visitors and crawlers hit, with the closest live page. Redirects are permanent (308) and never chain.">
        <form
          className="mb-5 grid gap-2 border border-rule bg-paper-2/40 p-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] md:items-center"
          onSubmit={(e) => {
            e.preventDefault()
            if (from && to) redirect.mutate({ fromPath: from, toPath: to }, { onSuccess: () => (setFrom(""), setTo("")) })
          }}
        >
          <Input className="h-10 font-mono text-[13px]" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="/apply/old-slug" aria-label="From path" />
          <ArrowRight className="mx-auto h-4 w-4 rotate-90 text-muted-foreground md:rotate-0" aria-hidden />
          <Input className="h-10 font-mono text-[13px]" value={to} onChange={(e) => setTo(e.target.value)} placeholder="/result/new-slug" aria-label="To path" />
          <Button type="submit" size="sm" disabled={redirect.isPending || !from || !to}>
            Add redirect
          </Button>
        </form>
        {r.isError ? (
          <ErrorNote error={r.error} />
        ) : !r.data ? (
          <Skeleton className="h-40" />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <SubHead aside={`${r.data.missing.length}`}>Broken links, most hit first</SubHead>
              {r.data.missing.length === 0 ? (
                <Empty>No broken links recorded.</Empty>
              ) : (
                <ul className="divide-y divide-rule">
                  {r.data.missing.map((m) => (
                    <li key={m.id} className="py-2.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate font-mono text-[12.5px] text-foreground">{m.fromPath}</span>
                        <span className="shrink-0 font-mono text-[11.5px] text-muted-foreground">
                          <span className="font-semibold text-brick">{n(m.hits)}</span> hits · {ago(m.lastHitAt)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-1 font-mono text-[11.5px] text-muted-foreground">
                          <CornerDownRight className="h-3 w-3 shrink-0" aria-hidden />
                          <span className="truncate">{m.suggestion ? `${m.suggestion} · ${Math.round((m.sim ?? 0) * 100)}% similar` : "No similar page"}</span>
                        </span>
                        <span className="flex shrink-0 items-center">
                          {m.suggestion && (
                            <Button size="sm" variant="outline" className="h-8" disabled={redirect.isPending} onClick={() => redirect.mutate({ fromPath: m.fromPath, toPath: m.suggestion! })}>
                              Redirect
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" className="h-8 w-8 px-0" aria-label={`Dismiss ${m.fromPath}`} disabled={delRedirect.isPending} onClick={() => delRedirect.mutate({ id: m.id })}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <SubHead aside={`${r.data.active.length}`}>Active redirects</SubHead>
              {r.data.active.length === 0 ? (
                <Empty>No redirects yet.</Empty>
              ) : (
                <ul className="divide-y divide-rule">
                  {r.data.active.map((a) => (
                    <li key={a.id} className="group flex items-center justify-between gap-3 py-2.5">
                      <span className="min-w-0 font-mono text-[12px]">
                        <span className="block truncate text-foreground">{a.fromPath}</span>
                        <span className="flex items-center gap-1 text-muted-foreground">
                          <CornerDownRight className="h-3 w-3 shrink-0" aria-hidden /> <PathLink path={a.toPath ?? "/"} />
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 font-mono text-[11.5px] text-muted-foreground">
                        {a.source !== "manual" && <Tag>{a.source}</Tag>}
                        <span className="tabular-nums">{n(a.hits)} hits</span>
                        <Button size="sm" variant="ghost" className="h-8 w-8 px-0 opacity-60 group-hover:opacity-100" aria-label={`Delete redirect ${a.fromPath}`} disabled={delRedirect.isPending} onClick={() => delRedirect.mutate({ id: a.id })}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Section>
    </div>
  )
}
