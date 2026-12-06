"use client"

import { Fragment, useState } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { ChevronRight, Loader2, RefreshCw, ScanSearch } from "lucide-react"
import { isSuperAdmin } from "@/lib/roles"
import { fetcher } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Button } from "@/components/admin/seo/autopilot/ui"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { OverviewTab, type OverviewResponse } from "@/components/admin/seo/OverviewTab"
import { DEFAULT_FILTERS, InventoryTab, type InventoryFilters } from "@/components/admin/seo/InventoryTab"
import { ViralTab } from "@/components/admin/seo/ViralTab"
import { AiTab } from "@/components/admin/seo/AiTab"
import { SearchTab } from "@/components/admin/seo/SearchTab"
import { KeywordsTab } from "@/components/admin/seo/KeywordsTab"
import { ContentTab } from "@/components/admin/seo/ContentTab"
import { SettingsTab } from "@/components/admin/seo/SettingsTab"
import { PageEditor } from "@/components/admin/seo/PageEditor"
import { AutopilotTab } from "@/components/admin/seo/autopilot/AutopilotTab"
import { ago, compact, type DeskTab, LiveDot, scoreTone, SEO_KEY, Tag, useSeoAction } from "@/components/admin/seo/shared"

/** Sections grouped by the job they do, so the rail scales as the desk grows. */
const RAIL: { group: string; tabs: { id: DeskTab; label: string }[] }[] = [
  { group: "Monitor", tabs: [{ id: "overview", label: "Front page" }, { id: "inventory", label: "Inventory" }, { id: "viral", label: "Viral wire" }] },
  { group: "Grow", tabs: [{ id: "ai", label: "AI answers" }, { id: "search", label: "Google search" }, { id: "keywords", label: "Keywords" }] },
  { group: "Automate", tabs: [{ id: "autopilot", label: "Autopilot" }] },
  { group: "Maintain", tabs: [{ id: "content", label: "Content ops" }, { id: "settings", label: "Settings" }] },
]

const TONE_WORD = { good: "In good shape", fair: "Needs attention", poor: "Needs work" } as const

function Masthead({ onNavigate }: { onNavigate: (t: DeskTab) => void }) {
  // Same key as the front page, so the request is shared, not repeated.
  const q = useQuery({ queryKey: [...SEO_KEY, "overview"], queryFn: () => fetcher<OverviewResponse>("/api/admin/seo/overview") })
  const run = useSeoAction<{ tasks: string[] }, { success: boolean }>("post", "/api/admin/seo/run", "Done. Every number on the desk is fresh.")
  const o = q.data?.overview
  const s = q.data?.status
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
  const busy = run.isPending

  return (
    <header className="border-b-[3px] border-double border-foreground pb-4">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 font-mono text-[13.5px] text-muted-foreground">
        <Link href="/admin/dashboard" className="hover:text-brick">
          Admin
        </Link>
        <ChevronRight className="h-3 w-3" aria-hidden />
        <span>System</span>
        <ChevronRight className="h-3 w-3" aria-hidden />
        <span className="text-foreground">SEO desk</span>
      </nav>

      <div className="mt-2 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[32px] font-bold leading-none tracking-tight text-foreground sm:text-[34px]">The Search Desk</h1>
            <Tag tone="solid">Super admin</Tag>
          </div>
          <p className="mt-2 max-w-2xl text-[15.5px] leading-relaxed text-muted-foreground">How every page performs in Google, Bing and AI answer engines, what is breaking out, and what to fix next.</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[13.5px] text-muted-foreground">
            <span className="text-foreground">{today}</span>
            <span aria-hidden>·</span>
            {s ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  {s.lastScanAt && <LiveDot />}
                  Last scan {ago(s.lastScanAt)}
                </span>
                <span aria-hidden>·</span>
                <span>{o ? `${compact(o.pages)} pages watched` : "-"}</span>
                {s.lastGscAt && (
                  <>
                    <span aria-hidden>·</span>
                    <span>Google synced {ago(s.lastGscAt)}</span>
                  </>
                )}
              </>
            ) : (
              <span>Loading the desk…</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-5">
          {o && o.pages > 0 && (
            <button type="button" onClick={() => onNavigate("overview")} className="group text-left" title="Average SEO score, lowered by pages with critical issues">
              <p className="font-mono text-[13.5px] text-muted-foreground">Site health</p>
              <p className="flex items-baseline gap-1">
                <span className={cn("font-display text-[44px] font-bold leading-none tabular-nums", scoreTone(o.health) === "poor" ? "text-brick" : "text-foreground")}>{o.health}</span>
                <span className="font-mono text-[14.5px] text-muted-foreground">/100</span>
              </p>
              <p className="font-mono text-[13px] text-muted-foreground group-hover:text-foreground">{TONE_WORD[scoreTone(o.health)]}</p>
            </button>
          )}
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={busy || !q.data?.migrated} onClick={() => run.mutate({ tasks: ["scan", "traffic"] })} title="Audit pages changed since the last scan and refresh traffic">
              {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />}
              Scan changes
            </Button>
            <Button size="sm" disabled={busy || !q.data?.migrated} onClick={() => run.mutate({ tasks: ["full-scan", "traffic"] })} title="Re-audit every page (up to 1,500 per run)">
              <ScanSearch className="mr-1.5 h-4 w-4" />
              Full scan
            </Button>
          </div>
        </div>
      </div>
    </header>
  )
}

/** SEO & AI-search desk (super admin only; every API behind it enforces the same). */
export default function SeoPage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const allowed = status === "authenticated" && !!session && isSuperAdmin(session.user.role)
  // The autopilot workspace keeps its state in the URL, so a shared link opens it directly.
  const [tab, setTabState] = useState<DeskTab>(() => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") === "autopilot" ? "autopilot" : "overview"))
  const setTab = (t: DeskTab) => {
    if (t !== "autopilot" && typeof window !== "undefined" && window.location.search) window.history.replaceState(null, "", window.location.pathname)
    setTabState(t)
  }
  const [filters, setFilters] = useState<InventoryFilters>(DEFAULT_FILTERS)
  const [editing, setEditing] = useState<{ type: string; id: string } | null>(null)

  if (status === "loading") {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32" />
        <Skeleton className="h-11" />
        <Skeleton className="h-96" />
      </div>
    )
  }
  if (!allowed) {
    router.push(session ? "/admin/dashboard" : "/login")
    return null
  }

  const open = (type: string, id: string) => setEditing({ type, id })
  const showIssue = (rule: string) => {
    setFilters({ ...DEFAULT_FILTERS, issue: rule, sort: "views" })
    setTab("inventory")
  }
  const go = (t: DeskTab) => {
    setTab(t)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  return (
    <div className="ap mx-auto w-full max-w-[1400px]">
      <Masthead onNavigate={go} />
      <Tabs value={tab} onValueChange={(v) => setTab(v as DeskTab)}>
        {/* Section rail: sticky, scrolls sideways on small screens. */}
        <div className="sticky top-0 z-20 -mx-1 mb-5 border-b border-rule bg-paper-3/95 px-1 backdrop-blur supports-[backdrop-filter]:bg-paper-3/80">
          <TabsList className="flex h-auto w-full justify-start gap-0 overflow-x-auto rounded-none bg-transparent p-0 [scrollbar-width:none]">
            {RAIL.map((g, gi) => (
              <Fragment key={g.group}>
                {gi > 0 && <span aria-hidden className="mx-3 h-5 w-px shrink-0 self-center bg-rule" />}
                <span className="mr-1 hidden shrink-0 self-center font-mono text-[12.5px] text-muted-foreground/80 xl:inline">{g.group}</span>
                {g.tabs.map((t) => (
                  <TabsTrigger
                    key={t.id}
                    value={t.id}
                    className="relative h-12 shrink-0 rounded-none bg-transparent px-3 font-display text-[16px] font-bold text-muted-foreground transition-colors hover:text-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:after:absolute data-[state=active]:after:inset-x-3 data-[state=active]:after:bottom-0 data-[state=active]:after:h-[3px] data-[state=active]:after:bg-brick"
                  >
                    {t.label}
                  </TabsTrigger>
                ))}
              </Fragment>
            ))}
          </TabsList>
        </div>

        {/* Only the open section mounts, so only its queries run. */}
        <TabsContent value="overview" className="mt-0">
          {tab === "overview" && <OverviewTab onOpen={open} onIssue={showIssue} onNavigate={go} />}
        </TabsContent>
        <TabsContent value="inventory" className="mt-0">
          {tab === "inventory" && <InventoryTab filters={filters} setFilters={setFilters} onOpen={open} />}
        </TabsContent>
        <TabsContent value="viral" className="mt-0">
          {tab === "viral" && <ViralTab onOpen={open} />}
        </TabsContent>
        <TabsContent value="ai" className="mt-0">
          {tab === "ai" && <AiTab onOpen={open} onNavigate={go} />}
        </TabsContent>
        <TabsContent value="search" className="mt-0">
          {tab === "search" && <SearchTab onOpen={open} onNavigate={go} />}
        </TabsContent>
        <TabsContent value="keywords" className="mt-0">
          {tab === "keywords" && <KeywordsTab />}
        </TabsContent>
        <TabsContent value="autopilot" className="mt-0">
          {tab === "autopilot" && <AutopilotTab />}
        </TabsContent>
        <TabsContent value="content" className="mt-0">
          {tab === "content" && <ContentTab onOpen={open} />}
        </TabsContent>
        <TabsContent value="settings" className="mt-0">
          {tab === "settings" && <SettingsTab />}
        </TabsContent>
      </Tabs>
      <PageEditor target={editing} onClose={() => setEditing(null)} />
    </div>
  )
}
