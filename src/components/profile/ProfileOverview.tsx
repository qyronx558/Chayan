"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, Bookmark, Copy } from "lucide-react"
import { toast } from "@/components/ui/toast"
import { formatDate } from "@/lib/utils"
import { focusSides, isAdminRole, jobFocus, roleLabel, strengthFromSteps, type JobFocus, type ProfileCounts, type ProfileRecord, type StrengthStep } from "@/lib/profile"
import { AccountRow, AccountSection } from "@/components/account/ui"
import { JOB_SIDES, type JobSide } from "@/components/account/sides"
import { tabHref } from "@/components/account/tabs"
import { JobActivity } from "@/components/profile/JobActivity"
import { FocusPicker } from "@/components/profile/JobPreferences"
import { ProfilePhoto } from "@/components/profile/ProfilePhoto"
import { SecuritySummary } from "@/components/profile/SecurityTab"

export interface AdminStats {
  uploads: number
  approved: number
  pendingReview: number
}

interface ProfileOverviewProps {
  profile: ProfileRecord
  counts: ProfileCounts
  adminStats: AdminStats
  steps: StrengthStep[]
  twoFactor: boolean
  onPhotoChange: (url: string | null) => Promise<void>
  onFocusChosen: (focus: JobFocus) => void
  onStep: (step: StrengthStep) => void
}

const FEW_STEPS = 3

const TRACKED: Record<JobSide, keyof ProfileCounts> = { government: "applications", private: "privateApplications" }

export function ProfileOverview({ profile, counts, adminStats, steps, twoFactor, onPhotoChange, onFocusChosen, onStep }: ProfileOverviewProps) {
  const admin = isAdminRole(profile.role)
  // Until a new member has chosen, neither kind of job is assumed.
  const chosen = admin || jobFocus(profile) !== null
  const wanted = chosen && !admin ? focusSides(profile) : []
  // Jobs already tracked on the other side stay visible, below what the member looks for now.
  const sides = [...wanted, ...(["government", "private"] as const).filter((s) => !wanted.includes(s) && counts[TRACKED[s]] > 0)]

  return (
    <div className="space-y-5">
      <Identity profile={profile} sides={wanted} onPhotoChange={onPhotoChange} />
      {admin && <AdminSummary profile={profile} stats={adminStats} />}
      {!chosen && (
        <AccountSection title="What are you looking for?" text="Your account will show only that. You can change it any time.">
          <FocusPicker value={null} onChange={onFocusChosen} />
        </AccountSection>
      )}
      {sides.map((side) => (
        <JobActivity key={side} side={side} />
      ))}
      <SecuritySummary profile={profile} twoFactor={twoFactor} href={tabHref("security")} />
      <Completeness steps={steps} onStep={onStep} />
      <section aria-label="Saved items" className="cj-card p-5 sm:p-6">
        <AccountRow icon={Bookmark} title="Saved items" text={counts.bookmarks === 0 ? "Nothing saved yet" : `${counts.bookmarks} saved`}>
          <Link href="/bookmarks" className="cj-link min-h-11">
            Open
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </AccountRow>
      </section>
    </div>
  )
}

function Identity({ profile, sides, onPhotoChange }: { profile: ProfileRecord; sides: JobSide[]; onPhotoChange: (url: string | null) => Promise<void> }) {
  const admin = isAdminRole(profile.role)
  return (
    <section aria-label="You" className="cj-card flex flex-wrap items-center gap-x-5 gap-y-4 p-5 sm:p-6">
      <ProfilePhoto src={profile.avatarUrl} name={profile.name} email={profile.email} onChange={onPhotoChange} className="sm:h-24 sm:w-24" />
      <div className="min-w-0 flex-1 basis-44">
        <h1 className="cj-title break-words text-foreground">{profile.name || "Your account"}</h1>
        <p className="break-words text-muted-foreground">{profile.headline || profile.email}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {admin && <span className="cj-badge !text-foreground">{roleLabel(profile.role)}</span>}
          {sides.map((side) => (
            <span key={side} data-tint={JOB_SIDES[side].tint} className="cj-badge gap-1.5 !text-foreground">
              <span className="cj-dot" aria-hidden />
              {JOB_SIDES[side].label} jobs
            </span>
          ))}
          <span className="cj-small text-muted-foreground">Joined {formatDate(profile.memberSince, "MMM yyyy")}</span>
        </div>
      </div>
      <Link href={tabHref("profile")} className="cj-btn cj-btn-outline w-full sm:w-auto">
        Edit profile
      </Link>
    </section>
  )
}

function Completeness({ steps, onStep }: { steps: StrengthStep[]; onStep: (step: StrengthStep) => void }) {
  const { pct, total, done } = strengthFromSteps(steps)
  const [all, setAll] = useState(false)
  const open = steps.filter((s) => !s.done)
  if (open.length === 0) return null
  return (
    <AccountSection id="profile-strength" title="Complete your profile" text={`${done} of ${total} done`} action={<span className="text-lg font-bold tabular-nums text-foreground">{pct}%</span>}>
      <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completed" className="h-2 overflow-hidden rounded-full bg-[var(--cj-surface-2)]">
        <div className="h-full rounded-full bg-ap-good" style={{ width: `${pct}%` }} />
      </div>
      <ul className="mt-3">
        {(all ? open : open.slice(0, FEW_STEPS)).map((step) => (
          <li key={step.key} className="flex items-center justify-between gap-4 border-t py-1.5 first:border-t-0">
            <span className="min-w-0 text-foreground">{step.label}</span>
            {step.href ? (
              <Link href={step.href} className="cj-link min-h-11 shrink-0">
                {step.actionLabel}
              </Link>
            ) : (
              <button type="button" onClick={() => onStep(step)} aria-label={`${step.actionLabel}: ${step.label}`} className="cj-link min-h-11 shrink-0">
                {step.actionLabel}
              </button>
            )}
          </li>
        ))}
      </ul>
      {open.length > FEW_STEPS && (
        <button type="button" className="cj-link mt-1 min-h-11" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? "Show less" : `Show all ${open.length}`}
        </button>
      )}
    </AccountSection>
  )
}

function AdminSummary({ profile, stats }: { profile: ProfileRecord; stats: AdminStats }) {
  const figures = [
    { label: "Uploaded", value: stats.uploads },
    { label: "Approved", value: stats.approved },
    { label: "Waiting for review", value: stats.pendingReview },
  ]

  function copyId() {
    navigator.clipboard.writeText(profile.id).then(
      () => toast("Admin ID copied", "success"),
      () => toast("The ID was not copied", "destructive")
    )
  }

  return (
    <AccountSection
      title="Your admin work"
      action={
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/review" className="cj-btn cj-btn-outline">
            Review queue
          </Link>
          <Link href="/admin/dashboard" className="cj-btn cj-btn-primary">
            Dashboard
          </Link>
        </div>
      }
    >
      <dl className="grid grid-cols-3 gap-3">
        {figures.map((f) => (
          <div key={f.label} className="flex min-w-0 flex-col-reverse justify-end rounded-[14px] bg-[var(--cj-surface-2)] px-4 py-3">
            <dt className="cj-small text-muted-foreground">{f.label}</dt>
            <dd className="text-2xl font-bold tabular-nums text-foreground">{f.value.toLocaleString("en-IN")}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-sm text-muted-foreground">You can edit</span>
        {profile.editableSections.map((s) => (
          <span key={s} className="cj-badge !text-foreground">
            {s}
          </span>
        ))}
      </div>
      <button type="button" onClick={copyId} className="cj-link mt-3 min-h-11">
        <Copy className="h-4 w-4" aria-hidden />
        Copy admin ID
      </button>
    </AccountSection>
  )
}
