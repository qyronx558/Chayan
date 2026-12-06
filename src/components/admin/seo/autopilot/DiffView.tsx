"use client"

import { Fragment, useMemo, type ReactNode } from "react"
import { Lock } from "lucide-react"
import { cn } from "@/lib/utils"
import { diffWords, type DiffOp } from "@/lib/seo-agent/diff"
import type { FaqItem } from "@/lib/seo/types"
import type { ChangeSet, RelatedLink } from "@/lib/seo-agent/types"

/** Field-by-field word diff, split or inline, with unverified facts marked in the draft. */

export const FIELD_LABEL: Record<string, string> = {
  metaTitle: "Search title",
  metaDescription: "Meta description",
  focusKeyword: "Focus keyword",
  tldr: "Quick answer",
  faq: "FAQ",
  relatedLinks: "Related links",
  noindex: "Search visibility",
  content: "Body",
  excerpt: "Excerpt",
  summary: "Summary",
  description: "Description",
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(h[1-6])[^>]*>/gi, "\n## ")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<br\s*\/?>|<\/(p|div|h[1-6]|tr|ul|ol|table|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim()
}

const faqText = (f: FaqItem[] | null | undefined) => (f ?? []).map((x) => `Q: ${x.q}\nA: ${x.a}`).join("\n\n")
const linksText = (l: RelatedLink[] | null | undefined) => (l ?? []).map((x) => `${x.title}  (${x.path})`).join("\n")

export interface FieldDiff {
  field: string
  before: string
  after: string
  html?: boolean
}

/** Turns a proposal's before/after into comparable text per field. */
export function fieldDiffs(before: ChangeSet & { view?: Record<string, string> }, after: ChangeSet, mode: "text" | "html" = "text"): FieldDiff[] {
  const out: FieldDiff[] = []
  const view = before.view ?? {}
  for (const [k, v] of Object.entries(after.seo ?? {})) {
    if (k === "faq") out.push({ field: k, before: faqText((before.seo?.faq as FaqItem[] | null) ?? null) || view.faq || "", after: faqText(v as FaqItem[]) })
    else if (k === "relatedLinks") out.push({ field: k, before: linksText((before.seo?.relatedLinks as RelatedLink[] | null) ?? null), after: linksText(v as RelatedLink[]) })
    else if (k === "noindex") out.push({ field: k, before: view.status ?? (before.seo?.noindex ? "Hidden from search" : "In search"), after: v ? "Hidden from search (noindex)" : "In search" })
    else out.push({ field: k, before: view[k] ?? String((before.seo as Record<string, unknown> | undefined)?.[k] ?? ""), after: String(v ?? "") })
  }
  for (const [k, v] of Object.entries(after.content ?? {})) {
    const b = before.content?.[k] ?? view[k] ?? ""
    const html = /<[a-z][\s\S]*>/i.test(v + b)
    out.push({ field: k, before: html && mode === "text" ? htmlToText(b) : b, after: html && mode === "text" ? htmlToText(v) : v, html })
  }
  return out
}

function Marked({ text, flags }: { text: string; flags: string[] }): ReactNode {
  if (!flags.length) return text
  const re = new RegExp(`(${flags.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g")
  return text.split(re).map((part, i) =>
    flags.includes(part) ? (
      <mark key={i} title="Not found on the page" className="bg-transparent text-ap-bad underline decoration-brick decoration-wavy decoration-1 underline-offset-2">
        {part}
      </mark>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    )
  )
}

function Ops({ ops, side, flags }: { ops: DiffOp[]; side: "before" | "after" | "inline"; flags: string[] }) {
  return (
    <>
      {ops.map((o, i) => {
        if (o.op === "eq") return <Fragment key={i}>{side === "after" || side === "inline" ? <Marked text={o.text} flags={flags} /> : o.text}</Fragment>
        if (o.op === "del" && side !== "after")
          return (
            <del key={i} className="bg-ap-bad/10 text-ap-bad decoration-brick/70">
              {o.text}
            </del>
          )
        if (o.op === "add" && side !== "before")
          return (
            <ins key={i} className="bg-ap-good-soft font-semibold text-foreground no-underline [box-shadow:inset_0_-2px_0_var(--ap-good)]">
              <Marked text={o.text} flags={flags} />
            </ins>
          )
        return null
      })}
    </>
  )
}

export function DiffView({ diffs, mode, flags = [], protectedNote = true }: { diffs: FieldDiff[]; mode: "split" | "inline"; flags?: string[]; protectedNote?: boolean }) {
  const computed = useMemo(() => diffs.map((d) => ({ ...d, ops: diffWords(d.before, d.after) })), [diffs])
  return (
    <div className="space-y-4">
      {computed.map((d) => (
        <section key={d.field} className="border border-rule">
          <header className="flex items-center justify-between border-b border-rule bg-paper-2/50 px-3 py-1.5">
            <h5 className="text-[13.5px] font-semibold">{FIELD_LABEL[d.field] ?? d.field}</h5>
            <span className="text-[12.5px] text-muted-foreground tabular-nums">
              {d.before.length} → {d.after.length} chars
            </span>
          </header>
          {mode === "split" ? (
            <div className="grid divide-y divide-rule md:grid-cols-2 md:divide-x md:divide-y-0">
              <div className="min-w-0 px-3 py-2.5">
                <p className="mb-1 text-[12px] text-muted-foreground">Now</p>
                <p className={cn("whitespace-pre-wrap break-words text-[15px] leading-relaxed", !d.before && "italic text-muted-foreground")}>{d.before ? <Ops ops={d.ops} side="before" flags={[]} /> : "empty"}</p>
              </div>
              <div className="min-w-0 px-3 py-2.5">
                <p className="mb-1 text-[12px] text-muted-foreground">Proposed</p>
                <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">
                  <Ops ops={d.ops} side="after" flags={flags} />
                </p>
              </div>
            </div>
          ) : (
            <p className="whitespace-pre-wrap break-words px-3 py-2.5 text-[15px] leading-relaxed">
              <Ops ops={d.ops} side="inline" flags={flags} />
            </p>
          )}
        </section>
      ))}
      {protectedNote && (
        <p className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
          <Lock className="h-3 w-3" aria-hidden /> Dates, fees, vacancies, eligibility and links are locked: no agent can change them.
        </p>
      )}
    </div>
  )
}

/** Google result preview, before and after. */
export function SerpPreview({ path, title, description, label }: { path: string; title: string; description: string; label: string }) {
  const host = typeof window !== "undefined" ? window.location.host : "chayanjobs.com"
  const crumbs = path.split("/").filter(Boolean)
  return (
    <div className="min-w-0 border border-rule bg-background p-4">
      <p className="mb-2 text-[12px] text-muted-foreground">{label}</p>
      <div className="font-sans">
        <p className="flex items-center gap-2 text-[13.5px] text-muted-foreground">
          <span className="inline-flex h-6 w-6 items-center justify-center border border-rule bg-paper-2 text-[12.5px] font-bold text-foreground">C</span>
          <span className="min-w-0 truncate">
            <span className="text-foreground">ChayanJobs</span> · {host} › {crumbs.join(" › ")}
          </span>
        </p>
        <p className={cn("mt-1 line-clamp-1 text-[18px] leading-snug text-[#1a0dab] dark:text-[#8ab4f8]", title.length > 65 && "after:content-['…']")} title={`${title.length} characters`}>
          {title.slice(0, 65)}
        </p>
        <p className="mt-0.5 line-clamp-2 text-[14.5px] leading-snug text-muted-foreground" title={`${description.length} characters`}>
          {description || <span className="italic">Google will pick text from the page.</span>}
        </p>
      </div>
    </div>
  )
}

/** How an AI answer engine could quote the page's direct answer. */
export function AiAnswerPreview({ answer, path, label }: { answer: string; path: string; label: string }) {
  return (
    <div className="min-w-0 border border-rule bg-background p-4">
      <p className="mb-2 text-[12px] text-muted-foreground">{label}</p>
      {answer ? (
        <p className="text-[15px] leading-relaxed">
          {answer}{" "}
          <span className="ml-0.5 inline-flex items-center border border-rule bg-paper-2 px-1.5 align-middle text-[12px] text-muted-foreground" title={path}>
            chayanjobs · 1
          </span>
        </p>
      ) : (
        <p className="text-[14.5px] italic text-muted-foreground">No direct answer: AI engines are likely to quote another site.</p>
      )}
    </div>
  )
}
