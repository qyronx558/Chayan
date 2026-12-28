"use client"

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Bookmark, CloudOff, X } from "lucide-react"
import { cleanTitle } from "@/lib/card-helpers"
import { formatDate } from "@/lib/utils"
import { toast } from "@/components/ui/toast"
import { useAccountList } from "@/hooks/useAccountList"
import { JOB_SIDES } from "@/components/account/sides"
import { AccountSkeleton, Spinner } from "@/components/account/ui"
import { ListMessage } from "@/components/listing/ListMessage"
import { DOC_KIND, type KindStyle } from "@/components/updates/kinds"
import { KindTile } from "@/components/updates/KindTile"

interface SavedPost {
  title: string
  slug: string
  department: { name: string }
}

/** One row of `/api/bookmarks`: exactly one of the posts is filled in. */
interface BookmarkRecord {
  id: string
  job: (SavedPost & { location: string | null; lastDate: string | null }) | null
  result: (SavedPost & { resultDate: string | null }) | null
  admitCard: (SavedPost & { examDate: string | null }) | null
  syllabus: SavedPost | null
  privateJob: { title: string; slug: string; company: { name: string }; location: string | null } | null
}

const KINDS = {
  government: { label: "Government jobs", style: JOB_SIDES.government },
  private: { label: "Private jobs", style: JOB_SIDES.private },
  admitCard: { label: "Admit cards", style: DOC_KIND["admit-card"] },
  result: { label: "Results", style: DOC_KIND.result },
  syllabus: { label: "Syllabus", style: DOC_KIND.syllabus },
} satisfies Record<string, { label: string; style: KindStyle }>

type Kind = keyof typeof KINDS

interface SavedItem {
  id: string
  kind: Kind
  href: string
  title: string
  from: string
  date: string | null
  fact: string | null
}

function jobDateText(lastDate: string | null): string | null {
  if (!lastDate) return null
  const closed = new Date(lastDate).getTime() < Date.now() - 86400000
  return `${closed ? "Closed" : "Last date"} ${formatDate(lastDate)}`
}

function toSavedItem({ id, job, privateJob, result, admitCard, syllabus }: BookmarkRecord): SavedItem | null {
  const base = (post: { title: string }, kind: Kind, from: string) => ({ id, kind, title: cleanTitle(post.title), from })
  if (job) return { ...base(job, "government", job.department.name), href: `/apply/${job.slug}`, date: job.lastDate, fact: [job.location, jobDateText(job.lastDate)].filter(Boolean).join(" · ") }
  if (privateJob) return { ...base(privateJob, "private", privateJob.company.name), href: `/private-jobs/${privateJob.slug}`, date: null, fact: privateJob.location }
  if (result) return { ...base(result, "result", result.department.name), href: `/result/${result.slug}`, date: result.resultDate, fact: result.resultDate && `Result ${formatDate(result.resultDate)}` }
  if (admitCard) return { ...base(admitCard, "admitCard", admitCard.department.name), href: `/admit-card/${admitCard.slug}`, date: admitCard.examDate, fact: admitCard.examDate && `Exam ${formatDate(admitCard.examDate)}` }
  if (syllabus) return { ...base(syllabus, "syllabus", syllabus.department.name), href: `/syllabus/${syllabus.slug}`, date: null, fact: null }
  return null
}

/** The server answers in pages of at most 100; read them all. */
async function loadSaved(): Promise<SavedItem[]> {
  const records: BookmarkRecord[] = []
  for (let page = 1, pages = 1; page <= pages; page++) {
    const res = await fetch(`/api/bookmarks?limit=100&page=${page}`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error("Saved items not loaded")
    records.push(...(json.data as BookmarkRecord[]))
    pages = json.pagination?.totalPages ?? 1
  }
  return records.map(toSavedItem).filter((i): i is SavedItem => i !== null)
}

export default function BookmarksPage() {
  const { status } = useSession()
  const router = useRouter()

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login?callbackUrl=/bookmarks")
  }, [status, router])

  return (
    <>
      <h1 className="cj-title mb-5 text-foreground">Saved items</h1>
      {status === "authenticated" ? <SavedItems /> : <AccountSkeleton />}
    </>
  )
}

function SavedItems() {
  const { items, failed, setItems, reload } = useAccountList(loadSaved, true)
  const [filter, setFilter] = useState<Kind | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)

  if (!items) {
    if (!failed) return <AccountSkeleton />
    return (
      <ListMessage icon={CloudOff} title="Could not load your saved items" text="Check your connection and try again.">
        <button type="button" className="cj-btn cj-btn-primary" onClick={reload}>
          Try again
        </button>
      </ListMessage>
    )
  }

  if (items.length === 0) {
    return (
      <ListMessage icon={Bookmark} title="Nothing saved yet" text="Press Save on any job, result or admit card to keep it here.">
        <div className="flex flex-wrap justify-center gap-2">
          <Link prefetch={false} href={JOB_SIDES.government.jobs} className="cj-btn cj-btn-outline">
            Government jobs
          </Link>
          <Link prefetch={false} href={JOB_SIDES.private.jobs} className="cj-btn cj-btn-outline">
            Private jobs
          </Link>
        </div>
      </ListMessage>
    )
  }

  const kinds = (Object.keys(KINDS) as Kind[]).map((kind) => ({ kind, count: items.filter((i) => i.kind === kind).length })).filter((k) => k.count > 0)
  const active = kinds.some((k) => k.kind === filter) ? filter : null
  const shown = active ? items.filter((i) => i.kind === active) : items

  async function remove(id: string) {
    setRemoving(id)
    const res = await fetch(`/api/bookmarks?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null)
    setRemoving(null)
    if (!res?.ok) {
      toast("This item was not removed. Please try again.", "destructive")
      return
    }
    setItems((all) => all && all.filter((i) => i.id !== id))
    toast("Removed from saved items", "success")
  }

  return (
    <>
      {kinds.length > 1 && (
        <div role="group" aria-label="Filter saved items" className="mb-4 flex flex-wrap gap-2">
          <button type="button" aria-pressed={active === null} onClick={() => setFilter(null)} className="cj-chip !h-11 !px-4 !text-sm">
            All
            <span className="tabular-nums opacity-70">{items.length}</span>
          </button>
          {kinds.map(({ kind, count }) => (
            <button key={kind} type="button" aria-pressed={active === kind} onClick={() => setFilter(kind)} className="cj-chip !h-11 !px-4 !text-sm">
              <span data-tint={KINDS[kind].style.tint} className="cj-dot" aria-hidden />
              {KINDS[kind].label}
              <span className="tabular-nums opacity-70">{count}</span>
            </button>
          ))}
        </div>
      )}
      <ul className="space-y-3">
        {shown.map((item) => (
          <li key={item.id} className="cj-card flex items-start gap-2 p-4 sm:p-5">
            <Link prefetch={false} href={item.href} className="group flex min-w-0 flex-1 items-start gap-4">
              <KindTile kind={KINDS[item.kind].style} date={item.date} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-semibold text-foreground group-hover:underline">{item.title}</span>
                <span className="block truncate text-sm text-muted-foreground">{item.from}</span>
                {item.fact && <span className="block text-sm text-muted-foreground">{item.fact}</span>}
              </span>
            </Link>
            <button type="button" onClick={() => remove(item.id)} disabled={removing === item.id} aria-label={`Remove ${item.title}`} className="cj-icon-btn">
              {removing === item.id ? <Spinner /> : <X className="h-4 w-4" aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
