"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { motion, AnimatePresence } from "framer-motion"
import { Ban, CalendarClock, Loader2, RotateCcw, Save, Scale, ShieldCheck, Wallet, X } from "lucide-react"
import { api, fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { SEO_ENTITY_TYPES } from "@/lib/seo/types"
import { BUILT_IN_BANNED } from "@/lib/seo-agent/banned"
import type { PriorityWeights } from "@/lib/seo-agent/types"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { n, typeLabel } from "../shared"
import { AP_BASE, AP_KEY, inrSmall, useAp, type AgentSettings } from "./data"
import { Switch, CARD, Button, ErrorNote, FacetChip, Score } from "./ui"

/** Every rule and limit of the autopilot, grouped into cards, saved together from a sticky bar. */

type Editable = Omit<AgentSettings, "migrated" | "updatedAt" | "lastOutcomeAt" | "modes">

export function ControlsView() {
  const q = useQuery({ queryKey: [...AP_KEY, "settings"], queryFn: () => fetcher<{ settings: AgentSettings; defaults: Editable }>(`${AP_BASE}/settings`) })
  if (q.isLoading) return <Skeleton className="h-[600px]" />
  if (q.error) return <ErrorNote error={q.error} />
  if (!q.data) return null
  return <Form key={q.data.settings.updatedAt ?? "new"} saved={q.data.settings} defaults={q.data.defaults} />
}

const KEYS: (keyof Editable)[] = [
  "enabled", "scheduleEnabled", "entityTypes", "maxTasksPerRun", "maxLlmCallsPerRun", "maxAppliesPerDay", "monthlyBudgetInr", "priceInPerMInr", "priceOutPerMInr",
  "minPriority", "cooldownDays", "rejectCooldownDays", "measureDays", "autoRevert", "criticMode", "draftModel", "criticModel", "groqFallback", "batchMode", "shards",
  "weights", "eligibility", "bannedPhrases", "maxKeywordDensity",
]

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function Form({ saved, defaults }: { saved: AgentSettings; defaults: Editable }) {
  const initial = useMemo(() => Object.fromEntries(KEYS.map((k) => [k, saved[k]])) as Editable, [saved])
  const [v, setV] = useState<Editable>(initial)
  const dirty = KEYS.filter((k) => !same(v[k], initial[k]))
  const save = useAp<Partial<Editable>>("patch", `${AP_BASE}/settings`, "Settings saved")
  const set = <K extends keyof Editable>(k: K, val: Editable[K]) => setV((x) => ({ ...x, [k]: val }))
  const reset = (k: keyof Editable) => set(k, defaults[k] as never)
  const field = (k: keyof Editable) => ({ changed: !same(v[k], initial[k]), isDefault: same(v[k], defaults[k]), onReset: () => reset(k) })

  // Ctrl+S saves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && dirty.length) {
        e.preventDefault()
        save.mutate(Object.fromEntries(dirty.map((k) => [k, v[k]])))
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [dirty, v, save])

  const perCallInr = (900 * v.priceInPerMInr + 450 * v.priceOutPerMInr) / 1e6
  const maxRunInr = v.maxLlmCallsPerRun * perCallInr * (v.criticMode === "off" ? 1 : 1.6)
  const runsPerMonth = v.scheduleEnabled ? 30 * 6 : 0

  return (
    <div className="space-y-6 pb-24">
      <div className="grid gap-6 xl:grid-cols-2">
        <Card icon={<Wallet className="h-4 w-4" />} title="Budget & limits" description="Hard stops. A run ends the moment any of them is reached.">
          <NumberField label="Monthly AI budget" suffix="₹" min={0} max={100000} step={50} value={v.monthlyBudgetInr} onChange={(x) => set("monthlyBudgetInr", x)} {...field("monthlyBudgetInr")} hint="Nothing is spent once this is used up, until the 1st of next month." />
          <NumberField label="Pages per run" min={1} max={2000} value={v.maxTasksPerRun} onChange={(x) => set("maxTasksPerRun", x)} {...field("maxTasksPerRun")} slider={[1, 400]} />
          <NumberField label="AI calls per run" min={0} max={2000} value={v.maxLlmCallsPerRun} onChange={(x) => set("maxLlmCallsPerRun", x)} {...field("maxLlmCallsPerRun")} slider={[0, 300]} hint="Drafts are batched (5–8 pages a call) and the reviewer adds about 60%." />
          <NumberField label="Autopilot changes per day" min={0} max={5000} value={v.maxAppliesPerDay} onChange={(x) => set("maxAppliesPerDay", x)} {...field("maxAppliesPerDay")} slider={[0, 200]} hint="Caps how fast the site changes on its own. Google prefers steady updates to mass edits." />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Input price / 1M tokens" suffix="₹" min={0} max={100000} step={0.5} value={v.priceInPerMInr} onChange={(x) => set("priceInPerMInr", x)} {...field("priceInPerMInr")} />
            <NumberField label="Output price / 1M tokens" suffix="₹" min={0} max={100000} step={0.5} value={v.priceOutPerMInr} onChange={(x) => set("priceOutPerMInr", x)} {...field("priceOutPerMInr")} />
          </div>
          <div className="grid grid-cols-3 gap-px border border-rule bg-rule">
            {[
              ["Max per run", inrSmall(maxRunInr)],
              ["Max per month", inrSmall(Math.min(v.monthlyBudgetInr, maxRunInr * runsPerMonth))],
              ["Pages per month", n(v.maxTasksPerRun * runsPerMonth)],
            ].map(([k, x]) => (
              <div key={k} className="bg-background px-3 py-2">
                <p className="text-[12px] text-muted-foreground">{k}</p>
                <p className="text-[16px] font-semibold tabular-nums">{x}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card icon={<CalendarClock className="h-4 w-4" />} title="Schedule & scale" description="Runs ride the existing feed windows, so the database wakes no extra time.">
          <Toggle label="Run in the scheduled windows" checked={v.scheduleEnabled} onChange={(x) => set("scheduleEnabled", x)} {...field("scheduleEnabled")} hint="Off: only runs you start yourself." />
          <Toggle label="Batch mode (about 50% cheaper)" checked={v.batchMode} onChange={(x) => set("batchMode", x)} {...field("batchMode")} hint="Drafts are sent as a Gemini batch job and collected in the next window. Best for big backfills." />
          <NumberField label="Parallel shards for background runs" min={1} max={16} value={v.shards} onChange={(x) => set("shards", x)} {...field("shards")} slider={[1, 16]} hint="Each shard takes a separate slice of the queue." />
          <div>
            <Label {...field("entityTypes")}>Content types the agents may work on</Label>
            <div className="flex flex-wrap gap-1.5">
              {SEO_ENTITY_TYPES.map((t) => (
                <FacetChip key={t} active={v.entityTypes.includes(t)} onClick={() => set("entityTypes", v.entityTypes.includes(t) ? (v.entityTypes.length > 1 ? v.entityTypes.filter((x) => x !== t) : v.entityTypes) : [...v.entityTypes, t])}>
                  {typeLabel(t)}
                </FacetChip>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Draft model" placeholder="site default" value={v.draftModel ?? ""} onChange={(x) => set("draftModel", x || null)} {...field("draftModel")} />
            <TextField label="Reviewer model" placeholder="same as draft" value={v.criticModel ?? ""} onChange={(x) => set("criticModel", x || null)} {...field("criticModel")} />
          </div>
          <Toggle label="Fall back to Groq when Gemini is rate-limited" checked={v.groqFallback} onChange={(x) => set("groqFallback", x)} {...field("groqFallback")} />
        </Card>

        <Card icon={<ShieldCheck className="h-4 w-4" />} title="Autopilot rules" description="What an agent must prove before it may apply changes without you, and how changes are judged.">
          <NumberField label="Reviewed proposals needed" min={5} max={1000} value={v.eligibility.minDecided} onChange={(x) => set("eligibility", { ...v.eligibility, minDecided: x })} {...field("eligibility")} slider={[5, 300]} />
          <NumberField label="Approval rate needed" suffix="%" min={50} max={100} value={Math.round(v.eligibility.minApprovalRate * 100)} onChange={(x) => set("eligibility", { ...v.eligibility, minApprovalRate: x / 100 })} {...field("eligibility")} slider={[50, 100]} />
          <NumberField label="No human reverts in the last" suffix="days" min={1} max={180} value={v.eligibility.revertWindowDays} onChange={(x) => set("eligibility", { ...v.eligibility, revertWindowDays: x })} {...field("eligibility")} />
          <div>
            <Label {...field("criticMode")}>AI reviewer</Label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", "Every draft"],
                  ["body", "Body edits only"],
                  ["off", "Off"],
                ] as const
              ).map(([k, l]) => (
                <FacetChip key={k} active={v.criticMode === k} onClick={() => set("criticMode", k)}>
                  {l}
                </FacetChip>
              ))}
            </div>
            {v.criticMode === "off" && <p className="mt-1.5 text-[13.5px] text-ap-bad">Without the reviewer, autopilot never applies anything: every draft needs you.</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Measure outcome after" suffix="days" min={7} max={90} value={v.measureDays} onChange={(x) => set("measureDays", x)} {...field("measureDays")} />
            <NumberField label="Leave a page alone for" suffix="days" min={1} max={365} value={v.cooldownDays} onChange={(x) => set("cooldownDays", x)} {...field("cooldownDays")} />
          </div>
          <NumberField label="After a reject, wait" suffix="days" min={1} max={365} value={v.rejectCooldownDays} onChange={(x) => set("rejectCooldownDays", x)} {...field("rejectCooldownDays")} />
          <Toggle label="Revert changes that lose traffic on their own" checked={v.autoRevert} onChange={(x) => set("autoRevert", x)} {...field("autoRevert")} hint="Off: a regressed change is flagged for you instead." />
        </Card>

        <Card icon={<Ban className="h-4 w-4" />} title="Content policy" description="Google spam policy and AdSense rules are built in. Add your own banned phrases on top.">
          <NumberField label="Max keyword density" suffix="%" min={1} max={10} step={0.5} value={Math.round(v.maxKeywordDensity * 1000) / 10} onChange={(x) => set("maxKeywordDensity", x / 100)} {...field("maxKeywordDensity")} />
          <TagInput label="Your banned phrases" values={v.bannedPhrases} onChange={(x) => set("bannedPhrases", x)} {...field("bannedPhrases")} />
          <details className="group">
            <summary className="cursor-pointer text-[13.5px] text-muted-foreground hover:text-foreground">Built-in list ({BUILT_IN_BANNED.length} phrases, always on)</summary>
            <p className="mt-2 flex flex-wrap gap-1">
              {BUILT_IN_BANNED.map((b) => (
                <span key={b} className="border border-rule px-1.5 py-0.5 text-[12.5px] text-muted-foreground">
                  {b}
                </span>
              ))}
            </p>
          </details>
        </Card>
      </div>

      <Weights v={v.weights} onChange={(w) => set("weights", w)} minPriority={v.minPriority} onMin={(x) => set("minPriority", x)} fieldW={field("weights")} fieldMin={field("minPriority")} />

      {/* Sticky save bar */}
      <AnimatePresence>
        {dirty.length > 0 && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={{ type: "spring", damping: 26, stiffness: 300 }} className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-[min(720px,calc(100%-2rem))] items-center gap-3 border border-rule bg-background px-5 py-3.5">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 bg-ap-warn" />
            <p className="min-w-0 flex-1 text-[15px]">
              <b>{dirty.length}</b> unsaved change{dirty.length > 1 ? "s" : ""}
              <span className="hidden text-[13px] text-muted-foreground sm:inline"> · Ctrl+S</span>
            </p>
            <Button variant="ghost" size="sm" onClick={() => setV(initial)}>
              Discard
            </Button>
            <Button size="sm" disabled={save.isPending} onClick={() => save.mutate(Object.fromEntries(dirty.map((k) => [k, v[k]])))}>
              {save.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />} Save
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Priority weights with live preview ────────────────────────────────────────

const WEIGHT_LABELS: Record<keyof PriorityWeights, [string, string]> = {
  impressions: ["Search impressions", "Pages Google already shows"],
  quickWin: ["Quick wins", "Position 4–20 with a low click rate"],
  views: ["Page views", "Popular pages first"],
  ai: ["AI search visits", "Pages AI assistants already send people to"],
  velocity: ["Trending", "Pages gaining traffic now"],
}

type FieldState = { changed: boolean; isDefault: boolean; onReset: () => void }

function Weights({ v, onChange, minPriority, onMin, fieldW, fieldMin }: { v: PriorityWeights; onChange: (w: PriorityWeights) => void; minPriority: number; onMin: (x: number) => void; fieldW: FieldState; fieldMin: FieldState }) {
  const [debounced, setDebounced] = useState(v)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(v), 400)
    return () => clearTimeout(t)
  }, [v])
  const preview = useQuery({
    queryKey: [...AP_KEY, "weights-preview", debounced],
    queryFn: () => api.post<{ pages: { entityType: string; entityId: string; title: string; path: string; priority: number; gscImpressions: number; views7d: number; gscPosition: number | null; seoScore: number; aiScore: number }[] }>(`${AP_BASE}/estimate`, { weights: debounced }),
    staleTime: 60_000,
  })
  const maxP = Math.max(1, ...(preview.data?.pages ?? []).map((p) => p.priority))
  return (
    <Card icon={<Scale className="h-4 w-4" />} title="What to fix first" description="Triage ranks pages by expected gain. Move the sliders and watch which pages rise to the top.">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="space-y-4">
          <Label {...fieldW}>Weights</Label>
          {(Object.keys(WEIGHT_LABELS) as (keyof PriorityWeights)[]).map((k) => (
            <label key={k} className="block">
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-[15px] font-semibold">{WEIGHT_LABELS[k][0]}</span>
                <span className="text-[13.5px] tabular-nums">{v[k].toFixed(1)}</span>
              </span>
              <input type="range" min={0} max={10} step={0.1} value={v[k]} onChange={(e) => onChange({ ...v, [k]: Number(e.target.value) })} className="mt-1 w-full accent-[var(--ap-accent)]" aria-label={WEIGHT_LABELS[k][0]} />
              <span className="block text-[13px] text-muted-foreground">{WEIGHT_LABELS[k][1]}</span>
            </label>
          ))}
          <NumberField label="Skip pages below priority" min={0} max={1000} step={0.5} value={minPriority} onChange={onMin} {...fieldMin} hint="Raise it to spend only on the pages that matter most." />
        </div>
        <div>
          <Label changed={false} isDefault onReset={() => {}}>
            <span className="inline-flex items-center gap-2">
              Top 10 with these weights {preview.isFetching && <Loader2 className="h-3 w-3 animate-spin" />}
            </span>
          </Label>
          {preview.error ? (
            <ErrorNote error={preview.error} />
          ) : (
            <ol className="divide-y divide-rule border-y border-rule">
              {(preview.data?.pages ?? []).map((p, i) => (
                <motion.li layout key={`${p.entityType}:${p.entityId}`} className="flex items-center gap-3 py-2" transition={{ duration: 0.25 }}>
                  <span className="w-5 shrink-0 text-right text-[12.5px] text-muted-foreground">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold">{p.title}</span>
                    <span className="flex items-center gap-2">
                      <span className="h-1 w-24 bg-paper-2">
                        <span className="block h-full bg-ap-accent" style={{ width: `${(p.priority / maxP) * 100}%` }} />
                      </span>
                      <span className="text-[12px] text-muted-foreground">
                        {n(p.gscImpressions)} impr · {n(p.views7d)} views{p.gscPosition ? ` · pos ${p.gscPosition.toFixed(0)}` : ""}
                      </span>
                    </span>
                  </span>
                  <Score value={p.seoScore} label="SEO" />
                </motion.li>
              ))}
              {preview.data && !preview.data.pages.length && <li className="py-4 text-[14.5px] text-muted-foreground">No page has a fixable issue right now.</li>}
            </ol>
          )}
        </div>
      </div>
    </Card>
  )
}

// ── Form atoms ────────────────────────────────────────────────────────────────

function Card({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <section className={CARD}>
      <header className="flex items-start gap-3 border-b border-rule px-5 py-4 sm:px-6">
        <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center bg-foreground text-background">{icon}</span>
        <div>
          <h3 className="text-[18px] font-bold leading-tight tracking-[-0.01em]">{title}</h3>
          <p className="mt-1 text-[14.5px] text-muted-foreground">{description}</p>
        </div>
      </header>
      <div className="space-y-5 px-5 py-5 sm:px-6">{children}</div>
    </section>
  )
}

function Label({ children, changed, isDefault, onReset }: { children: ReactNode } & FieldState) {
  return (
    <span className="mb-1.5 flex items-center justify-between gap-2">
      <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground">
        {changed && <span aria-label="Changed" className="h-2 w-2 bg-ap-warn" />}
        {children}
      </span>
      {!isDefault && (
        <button type="button" onClick={onReset} className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground" title="Reset to default">
          <RotateCcw className="h-3 w-3" /> default
        </button>
      )}
    </span>
  )
}

function NumberField({ label, value, onChange, min, max, step = 1, suffix, hint, slider, ...f }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; suffix?: string; hint?: string; slider?: [number, number] } & FieldState) {
  const [text, setText] = useState(String(value))
  // Follow outside changes (slider, reset, discard) without an effect.
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    setText(String(value))
  }
  const commit = (s: string) => {
    const x = Number(s)
    if (Number.isFinite(x)) onChange(Math.min(max, Math.max(min, x)))
    else setText(String(value))
  }
  const invalid = text !== "" && (Number(text) < min || Number(text) > max)
  return (
    <div>
      <Label {...f}>{label}</Label>
      <div className="flex items-center gap-3">
        {slider && <input type="range" min={slider[0]} max={slider[1]} step={step} value={Math.min(slider[1], value)} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-[var(--ap-accent)]" aria-label={label} />}
        <div className={cn("relative", slider ? "w-28" : "w-40")}>
          <Input type="number" inputMode="decimal" min={min} max={max} step={step} value={text} onChange={(e) => setText(e.target.value)} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => e.key === "Enter" && commit((e.target as HTMLInputElement).value)} aria-invalid={invalid} className={cn("h-9 pr-10 tabular-nums", invalid && "border-ap-bad")} />
          {suffix && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[12.5px] text-muted-foreground">{suffix}</span>}
        </div>
      </div>
      {invalid && <p className="mt-1 text-[12.5px] text-ap-bad">Between {min} and {max}</p>}
      {hint && <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  )
}

function TextField({ label, value, onChange, placeholder, ...f }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string } & FieldState) {
  return (
    <div>
      <Label {...f}>{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={80} className="h-9 text-[14.5px]" />
    </div>
  )
}

function Toggle({ label, checked, onChange, hint, ...f }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string } & FieldState) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <span className="flex items-center gap-1.5 text-[15px] font-semibold">
          {f.changed && <span aria-label="Changed" className="h-2 w-2 bg-ap-warn" />}
          {label}
        </span>
        {hint && <p className="mt-1 text-[14px] leading-snug text-muted-foreground">{hint}</p>}
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  )
}

function TagInput({ label, values, onChange, ...f }: { label: string; values: string[]; onChange: (v: string[]) => void } & FieldState) {
  const [text, setText] = useState("")
  const add = () => {
    const parts = text
      .split(/[,\n]/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length >= 2 && s.length <= 80 && !values.includes(s))
    if (parts.length) onChange([...values, ...parts].slice(0, 300))
    setText("")
  }
  return (
    <div>
      <Label {...f}>{label}</Label>
      <div className="flex min-h-9 flex-wrap items-center gap-1.5 border border-input px-2 py-1.5 focus-within:border-rule-2">
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 bg-ap-accent px-1.5 py-0.5 text-[13px] text-background">
            {v}
            <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))} className="opacity-70 hover:opacity-100">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault()
              add()
            } else if (e.key === "Backspace" && !text && values.length) onChange(values.slice(0, -1))
          }}
          onBlur={add}
          placeholder={values.length ? "" : "Type a phrase, press Enter"}
          className="min-w-[140px] flex-1 bg-transparent text-[14.5px] outline-none"
        />
      </div>
      <p className="mt-1 text-[12.5px] text-muted-foreground">{values.length}/300 · a draft containing any of these is blocked</p>
    </div>
  )
}

