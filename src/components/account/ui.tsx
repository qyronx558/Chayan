"use client"

import type { ComponentProps, ReactNode } from "react"
import { ChevronDown, Loader2, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Switch } from "@/components/ui/switch"
import { JOB_SIDES, type JobSide } from "@/components/account/sides"

/* Small pieces shared by every page of the account area. */

/** Dialogs render outside the page, so they need the account look themselves. */
export const ACCOUNT_DIALOG =
  "cj-home cj-soft max-h-[90dvh] w-[calc(100%-2rem)] gap-0 overflow-y-auto !rounded-[20px] border-[var(--cj-border)] bg-[var(--cj-surface)] p-5 text-foreground sm:max-w-md sm:p-6"

export function AccountSection({
  id,
  title,
  text,
  action,
  side,
  children,
}: {
  id?: string
  title: string
  text?: ReactNode
  action?: ReactNode
  /** Marks a section that belongs to only one kind of job. */
  side?: JobSide
  children?: ReactNode
}) {
  const kind = side && JOB_SIDES[side]
  return (
    <section id={id} tabIndex={id ? -1 : undefined} aria-label={title} className="cj-card scroll-mt-44 p-5 outline-none sm:p-6 lg:scroll-mt-24">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {kind && (
          <span data-tint={kind.tint} aria-hidden className="cj-tint flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border">
            <kind.icon className="h-5 w-5" strokeWidth={1.75} />
          </span>
        )}
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="cj-h3 !text-lg text-foreground">{title}</h2>
          {text && <p className="text-sm text-muted-foreground">{text}</p>}
        </div>
        {action}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </section>
  )
}

/** One fact or setting: what it is on the left, its control on the right. */
export function AccountRow({ id, icon: Icon, title, text, children }: { id?: string; icon?: LucideIcon; title: ReactNode; text?: ReactNode; children?: ReactNode }) {
  return (
    <div id={id} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-1 basis-52 items-center gap-3.5">
        {Icon && (
          <span className="cj-tile h-10 w-10" aria-hidden>
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </span>
        )}
        <div className="min-w-0">
          <p className="break-words font-semibold text-foreground">{title}</p>
          {text && <p className="break-words text-sm text-muted-foreground">{text}</p>}
        </div>
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-note`} role="alert" className="mt-1.5 text-sm font-medium text-brick">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-note`} className="mt-1.5 text-sm text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

export function SelectBox({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <span className={cn("relative block", className)}>
      <select {...props} className="cj-field appearance-none truncate !pr-10">
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </span>
  )
}

/** On is green and off is grey, with the thumb moving as well. */
export function AccountSwitch(props: ComponentProps<typeof Switch>) {
  return <Switch {...props} className="data-[state=checked]:bg-ap-good data-[state=unchecked]:bg-[var(--cj-border-strong)]" />
}

export function Spinner() {
  return <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
}

export function AccountSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <div className="space-y-5" aria-hidden>
        <div className="cj-skel h-9 w-48" />
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="cj-card flex items-center gap-4 p-5 sm:p-6">
            <div className="cj-skel h-12 w-12 shrink-0 !rounded-[14px]" />
            <div className="flex-1 space-y-2.5">
              <div className="cj-skel h-4 w-2/3" />
              <div className="cj-skel h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
