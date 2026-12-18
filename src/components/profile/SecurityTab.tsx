"use client"

import { useState } from "react"
import Link from "next/link"
import { signOut } from "next-auth/react"
import { Check, CircleAlert, Mail, MonitorSmartphone, Shield, ShieldCheck } from "lucide-react"
import { toast } from "@/components/ui/toast"
import { cn, formatDate } from "@/lib/utils"
import { isAdminRole, type ProfileRecord } from "@/lib/profile"
import { AccountRow, AccountSection, Spinner } from "@/components/account/ui"
import { tabHref } from "@/components/account/tabs"
import { PasswordSetting } from "@/components/profile/PasswordSetting"
import { TwoFactorSetting } from "@/components/profile/TwoFactorSetting"
import { securityChecks } from "@/components/profile/security-checks"

export interface SessionItem {
  id: string
  device: string
  location: string | null
  lastActiveAt: string
  current: boolean
}

export interface SignInItem {
  id: string
  success: boolean
  device: string
  createdAt: string
}

export interface ActivityEvent {
  id: string
  summary: string
  createdAt: string
}

interface SecurityTabProps {
  profile: ProfileRecord
  twoFactor: boolean
  /** Unused backup codes, or null when that is not known. */
  backupCodesLeft: number | null
  onTwoFactorChanged: () => void
  sessions: SessionItem[]
  signIns: SignInItem[]
  events: ActivityEvent[]
  loading: boolean
  onRefresh: () => void
}

const WHEN = "d MMM yyyy, h:mm a"
const FEW_EVENTS = 5

export function SecurityTab({ profile, twoFactor, backupCodesLeft, onTwoFactorChanged, sessions, signIns, events, loading, onRefresh }: SecurityTabProps) {
  const google = profile.signInMethod === "Google"
  const admin = isAdminRole(profile.role)
  return (
    <div className="space-y-5">
      <SecuritySummary profile={profile} twoFactor={twoFactor} />
      <AccountSection title="Signing in">
        <PasswordSetting changedAt={profile.passwordChangedAt} hasPassword={!google} />
        <TwoFactorSetting enabled={twoFactor} backupCodesLeft={backupCodesLeft} admin={admin} onChanged={onTwoFactorChanged} />
        <AccountRow icon={Mail} title="Email" text={profile.email}>
          {profile.emailVerifiedAt ? (
            <span className="cj-badge cj-badge-good">Verified</span>
          ) : (
            <Link href={tabHref("profile")} className="cj-btn cj-btn-outline">
              Verify
            </Link>
          )}
        </AccountRow>
      </AccountSection>
      <Devices sessions={sessions} loading={loading} onRefresh={onRefresh} />
      <RecentActivity events={events} signIns={signIns} loading={loading} logsHref={admin ? `/admin/logs?actor=${encodeURIComponent(profile.id)}` : undefined} />
    </div>
  )
}

/** The one thing a member needs to know: is the account safe, and if not, what is missing. */
export function SecuritySummary({ profile, twoFactor, href }: { profile: ProfileRecord; twoFactor: boolean; href?: string }) {
  const checks = securityChecks(profile, twoFactor)
  const missing = checks.filter((c) => !c.done).length
  const Icon = missing ? Shield : ShieldCheck
  return (
    <section aria-label="Security status" className="cj-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span data-tint={missing ? "amber" : "green"} aria-hidden className="cj-tint flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border">
          <Icon className="h-6 w-6" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1 basis-44">
          <h2 className="cj-h3 !text-lg text-foreground">{missing ? "Make your account safer" : "Your account is protected"}</h2>
          <p className="text-sm text-muted-foreground">{missing ? `${missing} ${missing === 1 ? "step" : "steps"} left` : "Everything is set up."}</p>
        </div>
        {href && (
          <Link href={href} className={cn("cj-btn w-full sm:w-auto", missing ? "cj-btn-primary" : "cj-btn-outline")}>
            {missing ? "Fix now" : "Review"}
          </Link>
        )}
      </div>
      <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
        {checks.map((c) => (
          <li key={c.key} className="flex items-center gap-2 text-sm font-medium text-foreground">
            {c.done ? <Check className="h-4 w-4 shrink-0 text-ap-good" aria-hidden /> : <CircleAlert className="h-4 w-4 shrink-0 text-ap-warn" aria-hidden />}
            {c.label}
          </li>
        ))}
      </ul>
    </section>
  )
}

async function endSession(body: { id: string } | { exceptCurrent: true }): Promise<boolean> {
  try {
    const res = await fetch("/api/users/me/sessions", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    if (res.ok) return true
    const json = await res.json().catch(() => ({}))
    toast((json as { error?: string }).error || "The device was not signed out.", "destructive")
  } catch {
    toast("The device was not signed out. Check your connection.", "destructive")
  }
  return false
}

const ALL_OTHERS = "others"

function Devices({ sessions, loading, onRefresh }: { sessions: SessionItem[]; loading: boolean; onRefresh: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const others = sessions.filter((s) => !s.current)

  async function end(id: string) {
    setBusy(id)
    const done = await endSession(id === ALL_OTHERS ? { exceptCurrent: true } : { id })
    setBusy(null)
    if (!done) return
    toast(id === ALL_OTHERS ? "Other devices signed out" : "Device signed out", "success")
    onRefresh()
  }

  return (
    <AccountSection
      title="Devices"
      text="Sign out any device you do not recognise."
      action={
        others.length > 0 && (
          <button type="button" className="cj-btn cj-btn-outline" disabled={busy !== null} onClick={() => end(ALL_OTHERS)}>
            {busy === ALL_OTHERS && <Spinner />}
            Sign out all others
          </button>
        )
      }
    >
      {loading ? (
        <div className="cj-skel h-12" />
      ) : sessions.length === 0 ? (
        <p className="text-muted-foreground">Your devices could not be loaded. Please reload the page.</p>
      ) : (
        sessions.map((s) => (
          <AccountRow key={s.id} icon={MonitorSmartphone} title={s.device} text={[s.location, s.current ? "Active now" : `Last active ${formatDate(s.lastActiveAt, WHEN)}`].filter(Boolean).join(" · ")}>
            {s.current ? (
              <>
                <span className="cj-badge cj-badge-good">This device</span>
                <button type="button" className="cj-btn cj-btn-outline" onClick={() => signOut()}>
                  Sign out
                </button>
              </>
            ) : (
              <button type="button" className="cj-btn cj-btn-outline" disabled={busy !== null} onClick={() => end(s.id)}>
                {busy === s.id && <Spinner />}
                Sign out
              </button>
            )}
          </AccountRow>
        ))
      )}
    </AccountSection>
  )
}

function RecentActivity({ events, signIns, loading, logsHref }: { events: ActivityEvent[]; signIns: SignInItem[]; loading: boolean; logsHref?: string }) {
  const [all, setAll] = useState(false)
  const rows = [
    ...events.map((e) => ({ id: e.id, text: e.summary, at: e.createdAt, alarm: false })),
    ...signIns.map((s) => ({ id: s.id, text: `${s.success ? "Signed in" : "Failed sign-in"} from ${s.device}`, at: s.createdAt, alarm: !s.success })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <AccountSection
      title="Recent activity"
      text="Sign-ins and changes to your account."
      action={
        logsHref && (
          <Link href={logsHref} className="cj-link min-h-11">
            System logs
          </Link>
        )
      }
    >
      {loading ? (
        <div className="cj-skel h-24" />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground">Nothing yet.</p>
      ) : (
        <>
          <ul className="divide-y">
            {(all ? rows : rows.slice(0, FEW_EVENTS)).map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-3 first:pt-0 last:pb-0">
                <span className={cn("min-w-0 break-words", r.alarm ? "font-semibold text-brick" : "text-foreground")}>{r.text}</span>
                <time dateTime={r.at} className="text-sm tabular-nums text-muted-foreground">
                  {formatDate(r.at, WHEN)}
                </time>
              </li>
            ))}
          </ul>
          {rows.length > FEW_EVENTS && (
            <button type="button" className="cj-link mt-2 min-h-11" aria-expanded={all} onClick={() => setAll((v) => !v)}>
              {all ? "Show less" : `Show all ${rows.length}`}
            </button>
          )}
        </>
      )}
    </AccountSection>
  )
}
