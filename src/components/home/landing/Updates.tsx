"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, ChevronRight } from "lucide-react"
import { cleanTitle, filterValidItems, getOrgAlias } from "@/lib/card-helpers"
import { formatDate } from "@/lib/utils"
import { EmptyRow, RowSkeleton, SectionHeader, useFeed } from "./shared"

type Raw = Record<string, unknown>

interface UpdateItem {
  id: string
  title: string
  org: string
  date: string | null
  href: string
}

const org = (raw: Raw) => getOrgAlias((raw.department as { name?: string })?.name ?? "")

const TABS = [
  {
    key: "results",
    label: "Results",
    href: "/results",
    endpoint: "/api/results?limit=6",
    map: (raw: Raw): UpdateItem => ({
      id: raw.id as string,
      title: raw.title as string,
      org: org(raw),
      date: (raw.resultDate as string) || (raw.createdAt as string) || null,
      href: `/result/${raw.slug as string}`,
    }),
  },
  {
    key: "admit-cards",
    label: "Admit cards",
    href: "/admit-cards",
    endpoint: "/api/admit-cards?limit=6",
    map: (raw: Raw): UpdateItem => ({
      id: raw.id as string,
      title: raw.title as string,
      org: org(raw),
      date: (raw.examDate as string) || null,
      href: `/admit-card/${raw.slug as string}`,
    }),
  },
  {
    key: "answer-keys",
    label: "Answer keys",
    href: "/answer-keys",
    endpoint: "/api/answer-keys?limit=6",
    map: (raw: Raw): UpdateItem => ({
      id: raw.id as string,
      title: raw.title as string,
      org: org(raw),
      date: (raw.createdAt as string) || null,
      href: `/answer-key/${raw.slug as string}`,
    }),
  },
  {
    key: "admissions",
    label: "Admissions",
    href: "/admissions",
    endpoint: "/api/admissions?limit=6",
    map: (raw: Raw): UpdateItem => ({
      id: raw.id as string,
      title: raw.title as string,
      org: org(raw),
      date: (raw.lastDate as string) || null,
      href: `/admission/${raw.slug as string}`,
    }),
  },
] as const

type Tab = (typeof TABS)[number]

function UpdateList({ tab }: { tab: Tab }) {
  const items = useFeed(tab.endpoint, tab.map)
  const list = items ? filterValidItems(items).slice(0, 6) : null

  if (list === null) return <RowSkeleton count={6} />
  if (list.length === 0) {
    return <EmptyRow text={`No new ${tab.label.toLowerCase()} yet.`} href={tab.href} linkLabel={`See all ${tab.label.toLowerCase()}`} />
  }
  return (
    <ul>
      {list.map((item) => (
        <li key={item.id}>
          <Link prefetch={false} href={item.href} className="cj-row flex items-center gap-3 px-3 py-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-foreground">{cleanTitle(item.title)}</span>
              <span className="cj-small mt-0.5 block truncate text-muted-foreground">
                {item.org}
                {item.date ? `${item.org ? " · " : ""}${formatDate(item.date, "d MMM yyyy")}` : ""}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  )
}

interface CalendarEvent {
  date: string
  label: string
  title: string
  department: string
  href: string
}

const toEvent = (raw: Raw) => raw as unknown as CalendarEvent

function UpcomingDates() {
  const events = useFeed("/api/exam-calendar?upcoming=1&limit=6", toEvent)

  return (
    <div className="cj-card flex min-w-0 flex-col" data-tour="deadlines-teaser">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--cj-border)] px-5 py-4">
        <h3 className="cj-h3 text-foreground">Upcoming dates</h3>
        <Link prefetch={false} href="/exam-calendar" className="cj-link group">
          Calendar
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </div>
      <div className="flex-1 p-2">
        {events === null ? (
          <RowSkeleton count={5} />
        ) : events.length === 0 ? (
          <EmptyRow text="Nothing due in the next few weeks." href="/exam-calendar" linkLabel="Open the exam calendar" />
        ) : (
          <ul>
            {events.slice(0, 6).map((e, i) => {
              const d = new Date(e.date)
              return (
                <li key={`${e.href}-${i}`}>
                  <Link prefetch={false} href={e.href} className="cj-row flex items-center gap-3 px-3 py-2.5">
                    <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[12px] border border-[var(--cj-border)] bg-[var(--cj-surface-2)] leading-none">
                      <span className="text-[0.6875rem] font-medium text-muted-foreground">{formatDate(d, "MMM")}</span>
                      <span className="mt-0.5 text-base font-bold tabular-nums text-foreground">{formatDate(d, "d")}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-foreground">{cleanTitle(e.title)}</span>
                      <span className="cj-small mt-0.5 block truncate text-muted-foreground">{e.label}</span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

export function Updates() {
  const [key, setKey] = useState<Tab["key"]>("results")
  const tab = TABS.find((t) => t.key === key) ?? TABS[0]

  return (
    <section className="cj-section pt-0 sm:pt-0" aria-label="Latest updates">
      <div className="cj-container">
        <SectionHeader title="Latest updates" subtitle="Results, admit cards and answer keys as they are released." />
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="cj-card flex min-w-0 flex-col lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cj-border)] px-5 py-4">
              <div className="cj-scroll -mx-1 flex gap-2 overflow-x-auto px-1" role="tablist" aria-label="Update type">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={t.key === key}
                    onClick={() => setKey(t.key)}
                    className="cj-chip h-8"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <Link prefetch={false} href={tab.href} className="cj-link group">
                View all
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </div>
            <div className="flex-1 p-2" role="tabpanel" aria-label={tab.label}>
              <UpdateList key={tab.key} tab={tab} />
            </div>
          </div>
          <UpcomingDates />
        </div>
      </div>
    </section>
  )
}
