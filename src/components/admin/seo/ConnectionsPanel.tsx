"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, CheckCircle2, Loader2, PlugZap, Save, Trash2 } from "lucide-react"
import { api, fetcher } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { ErrorNote, Notice, Section, SEO_KEY, StatusMark, Tag } from "./shared"

interface Field {
  name: string
  set: boolean
  source: "panel" | "env" | null
  preview: string | null
}
interface Group {
  id: "gsc" | "gemini" | "perplexity" | "openai" | "telegram"
  label: string
  configured: boolean
  fields: Field[]
}
interface StatusResponse {
  canSave: boolean
  error: string | null
  groups: Group[]
}
interface TestResult {
  ok: boolean
  message: string
  sites?: { siteUrl: string; permissionLevel: string }[]
  chats?: { id: string; title: string }[]
}

const HELP: Record<Group["id"], { what: string; steps: string[] }> = {
  gsc: {
    what: "Clicks, queries, positions and index status for every page.",
    steps: [
      "console.cloud.google.com → create (or pick) a project → APIs & Services → enable “Google Search Console API”.",
      "IAM & Admin → Service accounts → Create → open it → Keys → Add key → JSON. A file downloads.",
      "Paste that whole file below and press Save & test.",
      "Search Console → Settings → Users and permissions → Add user → the service-account email (shown after saving) → Restricted.",
      "Press Test, then pick your property.",
    ],
  },
  gemini: { what: "AI drafts (meta, TL;DR, FAQ) and Gemini citation checks. Free key.", steps: ["aistudio.google.com/apikey → Create API key → paste below."] },
  perplexity: { what: "Checks whether Perplexity cites your pages (paid, cents per check).", steps: ["perplexity.ai → Settings → API → Generate key → paste below."] },
  openai: { what: "Checks whether ChatGPT search cites your pages (paid, cents per check).", steps: ["platform.openai.com/api-keys → Create new secret key → paste below."] },
  telegram: {
    what: "Weekly SEO report in Telegram.",
    steps: ["In Telegram open @BotFather → /newbot → copy the token → paste below → Save & test.", "Send any message to your bot (or add it to your channel and post), press Test, pick the chat."],
  },
}

function useConnection(group: Group["id"], onResult: (r: TestResult | null) => void) {
  const qc = useQueryClient()
  const done = (r: { test?: TestResult }) => {
    onResult(r.test ?? null)
    if (r.test) toast(r.test.message, r.test.ok ? "success" : "default")
    qc.invalidateQueries({ queryKey: SEO_KEY })
  }
  const fail = (e: Error) => toast(e.message, "destructive")
  return {
    save: useMutation({ mutationFn: (b: { values?: Record<string, string>; serviceAccountJson?: string }) => api.post<{ test?: TestResult }>("/api/admin/seo/connections", { group, action: "save", ...b }), onSuccess: done, onError: fail }),
    test: useMutation({ mutationFn: () => api.post<{ test?: TestResult }>("/api/admin/seo/connections", { group, action: "test" }), onSuccess: done, onError: fail }),
    remove: useMutation({
      mutationFn: () => api.delete(`/api/admin/seo/connections?group=${group}`),
      onSuccess: () => {
        onResult(null)
        toast("Removed.", "success")
        qc.invalidateQueries({ queryKey: SEO_KEY })
      },
      onError: fail,
    }),
  }
}

function ConnectionCard({ g, canSave }: { g: Group; canSave: boolean }) {
  const [result, setResult] = useState<TestResult | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [json, setJson] = useState("")
  const [open, setOpen] = useState(!g.configured)
  const c = useConnection(g.id, setResult)
  const busy = c.save.isPending || c.test.isPending || c.remove.isPending
  const fromPanel = g.fields.some((f) => f.source === "panel")
  const set = (name: string, v: string) => setValues((x) => ({ ...x, [name]: v }))
  const submit = () => c.save.mutate({ values, serviceAccountJson: json || undefined }, { onSuccess: () => (setValues({}), setJson("")) })

  const input = (name: string, label: string, secret = true) => {
    const f = g.fields.find((x) => x.name === name)
    return (
      <label className="block">
        <span className="mb-1 block font-mono text-[12px] text-muted-foreground">{label}</span>
        <Input
          className="h-10 font-mono text-[13px]"
          type={secret ? "password" : "text"}
          autoComplete="off"
          value={values[name] ?? ""}
          placeholder={f?.preview ? `${f.preview} (leave empty to keep)` : ""}
          onChange={(e) => set(name, e.target.value)}
        />
      </label>
    )
  }

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-1.5">
            <StatusMark on={g.configured} label={g.configured ? "connected" : "not connected"} />
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-display text-[16px] font-semibold text-foreground">{g.label}</span>
              {g.configured ? <Tag tone="solid">{fromPanel ? "Connected" : "From server"}</Tag> : <Tag>Not connected</Tag>}
            </p>
            <p className="mt-0.5 text-[13.5px] text-muted-foreground">{HELP[g.id].what}</p>
            {g.id === "gsc" && (g.fields[0]?.preview || g.fields[2]?.preview) && (
              <p className="mt-1 truncate font-mono text-[11.5px] text-muted-foreground">
                {[g.fields[2]?.preview, g.fields[0]?.preview].filter(Boolean).join(" · ")}
              </p>
            )}
            {g.id !== "gsc" && g.fields.some((f) => f.preview) && (
              <p className="mt-1 truncate font-mono text-[11.5px] text-muted-foreground">{g.fields.filter((f) => f.preview).map((f) => f.preview).join(" · ")}</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {g.fields.some((f) => f.set) && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => c.test.mutate()}>
              {c.test.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <PlugZap className="mr-1.5 h-4 w-4" />} Test
            </Button>
          )}
          <Button size="sm" variant={g.configured ? "ghost" : "outline"} onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? "Close" : g.configured ? "Change" : "Connect"}
          </Button>
          {fromPanel && (
            <Button size="sm" variant="ghost" className="w-10 px-0" aria-label={`Remove ${g.label}`} disabled={busy} onClick={() => confirm(`Remove the saved ${g.label} keys?`) && c.remove.mutate()}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {result && (
        <div className="mt-3 pl-[1.4rem]">
          <Notice tone={result.ok ? "info" : "alert"} icon={result.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}>
            <p>{result.message}</p>
            {!!result.sites?.length && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {result.sites.map((s) => (
                  <Button key={s.siteUrl} size="sm" variant="outline" className="h-8 font-mono text-[12px]" disabled={busy} onClick={() => c.save.mutate({ values: { GSC_SITE_URL: s.siteUrl } })}>
                    Use {s.siteUrl}
                  </Button>
                ))}
              </div>
            )}
            {!!result.chats?.length && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {result.chats.map((ch) => (
                  <Button key={ch.id} size="sm" variant="outline" className="h-8 font-mono text-[12px]" disabled={busy} onClick={() => c.save.mutate({ values: { TELEGRAM_CHAT_ID: ch.id } })}>
                    Use {ch.title}
                  </Button>
                ))}
              </div>
            )}
          </Notice>
        </div>
      )}

      {open && (
        <div className="mt-4 grid gap-5 border-t border-dashed border-rule pt-4 pl-[1.4rem] md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
          <ol className="space-y-2">
            {HELP[g.id].steps.map((step, i) => (
              <li key={step} className="flex gap-2.5 text-[13px] leading-relaxed text-muted-foreground">
                <span className="font-display text-[15px] font-bold leading-snug text-foreground">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <div className="space-y-3">
            {g.id === "gsc" ? (
              <>
                <label className="block">
                  <span className="mb-1 block font-mono text-[12px] text-muted-foreground">Service-account JSON key {g.fields[1]?.set ? "(saved; paste only to replace)" : ""}</span>
                  <Textarea rows={4} className="font-mono text-[12px]" value={json} onChange={(e) => setJson(e.target.value)} placeholder='{"type": "service_account", "client_email": "…", "private_key": "-----BEGIN PRIVATE KEY-----…"}' />
                </label>
                {input("GSC_SITE_URL", "Property (Test lists the ones you can pick)", false)}
              </>
            ) : g.id === "telegram" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {input("TELEGRAM_BOT_TOKEN", "Bot token")}
                {input("TELEGRAM_CHAT_ID", "Chat ID (Test finds it)", false)}
              </div>
            ) : (
              input(g.fields[0].name, "API key")
            )}
            <div className="flex items-center gap-3">
              <Button size="sm" disabled={busy || !canSave || (!json.trim() && !Object.values(values).some((v) => v.trim()))} onClick={submit}>
                {c.save.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />} Save &amp; test
              </Button>
              <span className="font-mono text-[11.5px] text-muted-foreground">Stored encrypted. Never shown again.</span>
            </div>
          </div>
        </div>
      )}
    </li>
  )
}

export function ConnectionsPanel() {
  const q = useQuery({ queryKey: [...SEO_KEY, "connections"], queryFn: () => fetcher<StatusResponse>("/api/admin/seo/connections") })
  const connected = q.data?.groups.filter((g) => g.configured).length ?? 0
  return (
    <Section
      title="Connections"
      description="Paste API keys here instead of in Vercel or GitHub. They are stored encrypted and used by the desk and its scheduled runs. Every one is optional."
      actions={q.data && <Tag>{connected} of {q.data.groups.length} connected</Tag>}
    >
      {q.isError ? (
        <ErrorNote error={q.error} />
      ) : !q.data ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="space-y-3">
          {!q.data.canSave && (
            <Notice tone="alert" icon={<AlertTriangle className="h-4 w-4" />}>
              CRON_SECRET is not set on this server, so keys cannot be saved here. Add CRON_SECRET in Vercel (the same value as the GitHub secret) and redeploy.
            </Notice>
          )}
          {q.data.error && (
            <Notice tone="alert" icon={<AlertTriangle className="h-4 w-4" />}>
              {q.data.error}
            </Notice>
          )}
          <ul className="divide-y divide-rule border-t border-rule">
            {q.data.groups.map((g) => (
              <ConnectionCard key={g.id} g={g} canSave={q.data!.canSave} />
            ))}
          </ul>
        </div>
      )}
    </Section>
  )
}
