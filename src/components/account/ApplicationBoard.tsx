"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { CloudOff, Trash2 } from "lucide-react"
import { toast } from "@/components/ui/toast"
import { cn } from "@/lib/utils"
import { useAccountList } from "@/hooks/useAccountList"
import { AccountSkeleton, SelectBox } from "@/components/account/ui"
import { ConfirmDialog } from "@/components/account/ConfirmDialog"
import { JOB_SIDES, type JobSide } from "@/components/account/sides"
import { ListMessage } from "@/components/listing/ListMessage"

const URGENT_DAYS = 3

export interface BoardRow {
  id: string
  href: string
  title: string
  from: string
  tile: ReactNode
  /** The next date to act on. */
  next?: { text: string; daysLeft: number }
  /** Anything else worth a line, such as when it was applied to. */
  facts: string[]
  notes?: string | null
}

interface ApplicationBoardProps<T extends { status: S }, S extends string> {
  side: JobSide
  load: () => Promise<T[]>
  statuses: readonly { value: S; label: string }[]
  toRow: (item: T) => BoardRow
  order: (items: T[]) => T[]
  onMove: (item: T, status: S) => Promise<Response>
  onRemove: (item: T) => Promise<Response>
  emptyText: string
}

/** Switch between the two kinds of job search. Each has its own page, colour and stages. */
export function SideTabs({ current }: { current: JobSide }) {
  return (
    <nav aria-label="Kind of job" className="cj-tabs mt-4">
      {(Object.keys(JOB_SIDES) as JobSide[]).map((side) => (
        <Link prefetch={false} key={side} href={JOB_SIDES[side].applications} aria-current={side === current ? "page" : undefined} data-active={side === current} className="cj-tab">
          <span data-tint={JOB_SIDES[side].tint} className="cj-dot" aria-hidden />
          {JOB_SIDES[side].label}
        </Link>
      ))}
    </nav>
  )
}

/** Everything tracked on one side: filter by stage, change the stage, stop tracking. */
export function ApplicationBoard<T extends { status: S }, S extends string>({ side, load, statuses, toRow, order, onMove, onRemove, emptyText }: ApplicationBoardProps<T, S>) {
  const { items, failed, setItems, reload } = useAccountList(load, true)
  const [filter, setFilter] = useState<S | null>(null)
  const [removing, setRemoving] = useState<T | null>(null)

  if (!items) {
    if (!failed) return <AccountSkeleton />
    return (
      <ListMessage icon={CloudOff} title="Could not load your applications" text="Check your connection and try again.">
        <button type="button" className="cj-btn cj-btn-primary" onClick={reload}>
          Try again
        </button>
      </ListMessage>
    )
  }

  if (items.length === 0) {
    return (
      <ListMessage icon={JOB_SIDES[side].icon} title="Nothing tracked yet" text={emptyText}>
        <Link prefetch={false} href={JOB_SIDES[side].jobs} className="cj-btn cj-btn-primary">
          {JOB_SIDES[side].browse}
        </Link>
      </ListMessage>
    )
  }

  const idOf = (item: T) => toRow(item).id
  const stages = statuses.map((s) => ({ ...s, count: items.filter((i) => i.status === s.value).length })).filter((s) => s.count > 0)
  // The last job of a stage may just have moved on: fall back to everything.
  const active = stages.some((s) => s.value === filter) ? filter : null
  const shown = order(active ? items.filter((i) => i.status === active) : items)

  async function move(item: T, status: S) {
    const setStatus = (next: S) => setItems((all) => all && all.map((i) => (idOf(i) === idOf(item) ? { ...i, status: next } : i)))
    setStatus(status)
    const res = await onMove(item, status).catch(() => null)
    if (res?.ok) {
      toast(`Moved to ${statuses.find((s) => s.value === status)?.label}`, "success")
      void reload()
    } else {
      setStatus(item.status)
      toast("The stage was not changed. Please try again.", "destructive")
    }
  }

  async function remove(item: T): Promise<boolean> {
    const res = await onRemove(item).catch(() => null)
    if (!res?.ok) {
      toast("This job was not removed. Please try again.", "destructive")
      return false
    }
    setItems((all) => all && all.filter((i) => idOf(i) !== idOf(item)))
    toast("Removed from your applications", "success")
    return true
  }

  return (
    <>
      {stages.length > 1 && (
        <div role="group" aria-label="Filter by stage" className="mb-4 flex flex-wrap gap-2">
          <StageChip label="All" count={items.length} active={active === null} onClick={() => setFilter(null)} />
          {stages.map((s) => (
            <StageChip key={s.value} label={s.label} count={s.count} active={active === s.value} onClick={() => setFilter(s.value)} />
          ))}
        </div>
      )}
      <ul className="space-y-3">
        {shown.map((item) => {
          const row = toRow(item)
          return (
            <li key={row.id} className="cj-card flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:p-5">
              <Link prefetch={false} href={row.href} className="group flex min-w-0 flex-1 basis-64 items-start gap-4">
                {row.tile}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold text-foreground group-hover:underline">{row.title}</span>
                  <span className="block truncate text-sm text-muted-foreground">{row.from}</span>
                  {row.next && <span className={cn("block text-sm font-medium", row.next.daysLeft <= URGENT_DAYS ? "text-brick" : "text-foreground")}>{row.next.text}</span>}
                  {row.facts.length > 0 && <span className="block text-sm text-muted-foreground">{row.facts.join(" · ")}</span>}
                  {row.notes && <span className="mt-1 block break-words text-sm text-foreground">{row.notes}</span>}
                </span>
              </Link>
              <div className="flex w-full items-center gap-1 sm:w-auto">
                <SelectBox aria-label={`Stage of ${row.title}`} value={item.status} onChange={(e) => move(item, e.target.value as S)} className="min-w-0 flex-1 sm:w-40 sm:flex-none">
                  {statuses.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </SelectBox>
                <button type="button" onClick={() => setRemoving(item)} aria-label={`Remove ${row.title}`} className="cj-icon-btn">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this job?"
        text="Its stage and dates are deleted from your applications."
        confirmLabel="Remove"
        onConfirm={async () => (removing ? remove(removing) : true)}
      />
    </>
  )
}

function StageChip({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className="cj-chip !h-11 !px-4 !text-sm">
      {label}
      <span className="tabular-nums opacity-70">{count}</span>
    </button>
  )
}
