"use client"

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useSession } from "next-auth/react"
import { useRouter, useSearchParams } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { UserX } from "lucide-react"
import { toast } from "@/components/ui/toast"
import {
  buildStrengthSteps,
  focusSides,
  isAdminRole,
  normalizeProfileResponse,
  type JobFocus,
  type ProfileCounts,
  type ProfileRecord,
  type StrengthStep,
} from "@/lib/profile"
import { profileUpdateSchema, type ProfileUpdateInput } from "@/lib/profile-schemas"
import { AccountSkeleton } from "@/components/account/ui"
import { profileTab, tabHref, type ProfileTab } from "@/components/account/tabs"
import { ListMessage } from "@/components/listing/ListMessage"
import { JobPreferences, setFocus } from "@/components/profile/JobPreferences"
import { NotificationSettings, type Preferences } from "@/components/profile/NotificationSettings"
import { PersonalDetails } from "@/components/profile/PersonalDetails"
import { ProfileOverview, type AdminStats } from "@/components/profile/ProfileOverview"
import { ResumeCard, type ResumeState } from "@/components/profile/ResumeCard"
import { SaveBar } from "@/components/profile/SaveBar"
import { SecurityTab, type ActivityEvent, type SessionItem, type SignInItem } from "@/components/profile/SecurityTab"
import { SettingsPanel } from "@/components/profile/SettingsPanel"

const EMPTY_COUNTS: ProfileCounts = { applications: 0, privateApplications: 0, bookmarks: 0, savedJobs: 0, comments: 0 }

function toFormValues(p: ProfileRecord): ProfileUpdateInput {
  return {
    name: p.name ?? "",
    language: (p.language as ProfileUpdateInput["language"]) ?? "English",
    phone: p.phone ?? "",
    qualification: p.qualification ?? "",
    dateOfBirth: p.dateOfBirth ? p.dateOfBirth.slice(0, 10) : "",
    preferredStates: p.preferredStates,
    interestedCategories: p.interestedCategories,
    govInterest: p.govInterest,
    privateInterest: p.privateInterest,
    headline: p.headline ?? "",
    experienceYears: p.experienceYears,
    expectedSalary: p.expectedSalary,
    skills: p.skills,
    preferredCities: p.preferredCities,
    workModes: p.workModes as ProfileUpdateInput["workModes"],
    jobTypes: p.jobTypes as ProfileUpdateInput["jobTypes"],
  }
}

const TITLES: Record<Exclude<ProfileTab, "overview">, string> = {
  profile: "Personal details",
  preferences: "Job preferences",
  resume: "Resume",
  security: "Security",
  notifications: "Notifications",
  settings: "Settings",
}

const MAX_SKILLS = 20
const MAX_SKILL_LENGTH = 40

function ProfilePageInner() {
  const { data: session, status, update } = useSession()
  const router = useRouter()
  const searchParams = useSearchParams()
  const activeTab = profileTab(searchParams.get("tab"))

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [profile, setProfile] = useState<ProfileRecord | null>(null)
  const [counts, setCounts] = useState<ProfileCounts>(EMPTY_COUNTS)
  const [adminStats, setAdminStats] = useState<AdminStats>({ uploads: 0, approved: 0, pendingReview: 0 })
  const [resume, setResume] = useState<ResumeState | null>(null)
  const [prefs, setPrefs] = useState<Preferences | null>(null)
  const [prefsLoading, setPrefsLoading] = useState(true)
  const [twoFactor, setTwoFactor] = useState(false)
  const [backupCodesLeft, setBackupCodesLeft] = useState<number | null>(null)
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [signIns, setSignIns] = useState<SignInItem[]>([])
  const [sessionsLoading, setSessionsLoading] = useState(true)
  const [events, setEvents] = useState<ActivityEvent[]>([])

  const form = useForm<ProfileUpdateInput>({
    resolver: zodResolver(profileUpdateSchema),
    mode: "onChange",
    defaultValues: {
      name: "",
      language: "English",
      phone: "",
      qualification: "",
      dateOfBirth: "",
      preferredStates: [],
      interestedCategories: [],
      govInterest: null,
      privateInterest: null,
      headline: "",
      experienceYears: null,
      expectedSalary: null,
      skills: [],
      preferredCities: [],
      workModes: [],
      jobTypes: [],
    },
  })
  const { reset, handleSubmit, formState } = form
  const { isDirty: dirty, dirtyFields, errors } = formState
  // Read by the loaders below, which must not run again on every keystroke.
  const edited = useRef(dirtyFields)
  useEffect(() => {
    edited.current = dirtyFields
  })

  const admin = isAdminRole(profile?.role ?? session?.user?.role)

  const steps = useMemo(() => buildStrengthSteps(profile, counts), [profile, counts])

  /** Loads the account. Edits that are not saved yet stay in the form, except the fields named in `refresh`. */
  const fetchMe = useCallback(async (refresh: "all" | (keyof ProfileUpdateInput)[] = []) => {
    const res = await fetch("/api/users/me")
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || "Failed to load profile")
    const p = normalizeProfileResponse(json.data as Record<string, unknown>)
    if (!p) throw new Error("Invalid profile response")
    const c = (json.data as { counts?: Partial<ProfileCounts> }).counts
    const a = (json.data as { adminStats?: { uploads?: number; approved?: number; pendingReview?: number } }).adminStats
    const nextCounts: ProfileCounts = {
      applications: c?.applications ?? 0,
      privateApplications: c?.privateApplications ?? 0,
      bookmarks: c?.bookmarks ?? 0,
      savedJobs: c?.savedJobs ?? 0,
      comments: c?.comments ?? 0,
    }
    if (a) setAdminStats({ uploads: a.uploads ?? 0, approved: a.approved ?? 0, pendingReview: a.pendingReview ?? 0 })
    setProfile(p)
    setCounts(nextCounts)
    const typed = form.getValues()
    const keep = refresh === "all" ? [] : (Object.keys(edited.current) as (keyof ProfileUpdateInput)[]).filter((k) => !refresh.includes(k))
    reset(toFormValues(p))
    for (const key of keep) form.setValue(key, typed[key], { shouldDirty: true, shouldValidate: true })
    const r = (json.data as { resume?: { fileName?: string; fileType?: string; fileSize?: number; updatedAt?: string } | null }).resume
    setResume(r?.fileName ? { fileName: r.fileName, fileType: r.fileType ?? "application/pdf", fileSize: r.fileSize ?? 0, updatedAt: r.updatedAt ?? new Date().toISOString() } : null)
  }, [form, reset])

  const fetchPrefs = useCallback(async () => {
    setPrefsLoading(true)
    try {
      const res = await fetch("/api/user/notifications/preferences")
      const json = await res.json()
      if (res.ok && json.success) setPrefs(json.data as Preferences)
    } catch { /* ignore */ } finally {
      setPrefsLoading(false)
    }
  }, [])

  const fetchTwoFactor = useCallback(async () => {
    try {
      const res = await fetch("/api/users/me/two-factor")
      const json = await res.json()
      if (!res.ok || !json.success) return
      const data = json.data as { enabled?: boolean; backupCodesLeft?: number }
      setTwoFactor(data.enabled === true)
      setBackupCodesLeft(data.backupCodesLeft ?? null)
    } catch { /* ignore */ }
  }, [])

  const fetchSessions = useCallback(async () => {
    setSessionsLoading(true)
    try {
      const [s, a] = await Promise.all([fetch("/api/users/me/sessions"), fetch("/api/users/me/activity")])
      const sj = await s.json().catch(() => ({}))
      if (s.ok && (sj as { success?: boolean }).success) setSessions((sj as { data?: SessionItem[] }).data ?? [])
      const aj = await a.json().catch(() => ({}))
      if (a.ok && (aj as { success?: boolean }).success) {
        const d = (aj as { data?: { events?: ActivityEvent[]; signIns?: SignInItem[] } }).data
        setEvents(d?.events ?? [])
        setSignIns(d?.signIns ?? [])
      }
    } catch { /* ignore */ } finally {
      setSessionsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push(`/login?callbackUrl=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`)
      return
    }
    if (status !== "authenticated") return
    let cancelled = false
    Promise.all([fetchMe().catch(() => undefined), fetchPrefs(), fetchTwoFactor(), fetchSessions()]).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [status, router, fetchMe, fetchPrefs, fetchTwoFactor, fetchSessions])

  const usedToken = useRef<string | null>(null)
  useEffect(() => {
    if (status !== "authenticated") return
    const emailVerify = searchParams.get("emailVerify")
    const emailConfirm = searchParams.get("emailConfirm")
    const token = emailVerify ?? emailConfirm
    // A link works once: use it once, then take it out of the address.
    if (!token || usedToken.current === token) return
    usedToken.current = token
    router.replace(tabHref("profile"), { scroll: false })
    if (emailVerify) {
      fetch("/api/users/me/email-verify", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: emailVerify }) })
        .then((r) => r.json())
        .then((j) => {
          if (j.success) {
            toast("Email verified", "success")
            fetchMe().catch(() => undefined)
          } else toast(j.error || "Verification failed", "destructive")
        })
        .catch(() => toast("Verification failed", "destructive"))
    }
    if (emailConfirm) {
      fetch("/api/users/me/email-change", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: emailConfirm }) })
        .then((r) => r.json())
        .then((j) => {
          if (j.success) {
            toast("Email changed", "success")
            fetchMe().catch(() => undefined)
          } else toast(j.error || "Email change failed", "destructive")
        })
        .catch(() => toast("Email change failed", "destructive"))
    }
  }, [status, searchParams, router, fetchMe])

  useEffect(() => {
    if (!dirty) return
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    // Links inside the site do not trigger the browser's own warning.
    const onLink = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (!link || link.target === "_blank" || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (link.origin !== window.location.origin || link.pathname === window.location.pathname) return
      if (window.confirm("Leave without saving your changes?")) return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener("beforeunload", handler)
    document.addEventListener("click", onLink, true)
    return () => {
      window.removeEventListener("beforeunload", handler)
      document.removeEventListener("click", onLink, true)
    }
  }, [dirty])

  async function onPhotoChange(url: string | null) {
    setProfile((p) => p && { ...p, avatarUrl: url })
    await update({ image: url }).catch(() => undefined)
  }

  async function onSave(data: ProfileUpdateInput) {
    setSaving(true)
    try {
      const res = await fetch("/api/users", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
      const json = await res.json()
      if (!res.ok) {
        toast(json.error || "Failed to save changes", "destructive")
        return
      }
      await update({ name: data.name }).catch(() => undefined)
      // Saved values are the new starting point even if the reload below fails.
      reset(data)
      await fetchMe("all").catch(() => undefined)
      toast("Changes saved", "success")
    } catch {
      toast("Failed to save changes", "destructive")
    } finally {
      setSaving(false)
    }
  }

  function onDiscard() {
    if (!profile) return
    reset(toFormValues(profile))
  }

  const pendingAnchor = useRef<string | null>(null)

  function openStep(step: StrengthStep) {
    if (!step.targetTab || !step.targetAnchor) return
    pendingAnchor.current = step.targetAnchor
    router.push(tabHref(step.targetTab as ProfileTab))
  }

  // A step of the overview opens its section, then its field.
  useEffect(() => {
    const anchor = pendingAnchor.current
    if (!anchor || activeTab === "overview") return
    pendingAnchor.current = null
    const timer = window.setTimeout(() => {
      const el = document.getElementById(anchor)
      if (!el) return
      el.scrollIntoView({ block: "center" })
      ;(el.querySelector<HTMLElement>("input:not([type=file]), select, button") ?? el).focus({ preventScroll: true })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [activeTab])

  function chooseFocus(focus: JobFocus) {
    setFocus(form, focus)
    router.push(tabHref("preferences"))
  }

  function addSkills(found: string[]) {
    const have = form.getValues("skills") ?? []
    const known = new Set(have.map((s) => s.toLowerCase()))
    const added = found.filter((s) => s.length <= MAX_SKILL_LENGTH && !known.has(s.toLowerCase())).slice(0, MAX_SKILLS - have.length)
    if (added.length === 0) {
      toast("These skills are already in your profile")
      return
    }
    form.setValue("skills", [...have, ...added], { shouldDirty: true, shouldValidate: true })
    toast(`${added.length} ${added.length === 1 ? "skill" : "skills"} added. Save to keep them.`, "success")
  }

  async function handleEmailVerify() {
    const res = await fetch("/api/users/me/email-verify", { method: "POST" })
    const json = await res.json()
    if (!res.ok) {
      toast(json.error || "Could not send verification email", "destructive")
      return
    }
    toast("Verification link sent to your email", "success")
  }

  async function handleSendPhoneCode(): Promise<{ sent: boolean; devCode: string | null }> {
    const phone = form.getValues("phone") ?? ""
    if (!phone) {
      toast("Enter your mobile number first", "destructive")
      return { sent: false, devCode: null }
    }
    const res = await fetch("/api/auth/phone-verify/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) })
    const json = await res.json()
    if (!res.ok) {
      toast(json.error || "Could not send code", "destructive")
      return { sent: false, devCode: null }
    }
    toast("Code sent by SMS", "success")
    return { sent: true, devCode: typeof json.devCode === "string" ? json.devCode : null }
  }

  async function handleConfirmPhoneCode(code: string): Promise<boolean> {
    const res = await fetch("/api/auth/phone-verify/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ otp: code }) })
    const json = await res.json()
    if (!res.ok) {
      toast(json.error || "Invalid code", "destructive")
      return false
    }
    toast("Mobile number verified", "success")
    // The server keeps the number in its own format; take that one into the form.
    await fetchMe(["phone"]).catch(() => undefined)
    return true
  }

  async function handleChangeEmail(next: string): Promise<boolean> {
    const res = await fetch("/api/users/me/email-change", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ newEmail: next }) })
    const json = await res.json()
    if (!res.ok) {
      toast(json.error || "Could not request email change", "destructive")
      return false
    }
    toast(`Confirmation link sent to ${next}`, "success")
    return true
  }

  async function changePrefs(patch: Preferences) {
    if (!prefs) return
    const before = Object.fromEntries(Object.keys(patch).map((k) => [k, prefs[k]]))
    setPrefs((p) => p && { ...p, ...patch })
    try {
      const res = await fetch("/api/user/notifications/preferences", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) })
      if (res.ok) return
      const json = await res.json().catch(() => ({}))
      toast((json as { error?: string }).error || "Could not save this alert", "destructive")
    } catch {
      toast("Could not save this alert. Check your connection.", "destructive")
    }
    // Show what is really stored.
    setPrefs((p) => p && { ...p, ...before })
  }

  if (loading) return <AccountSkeleton />

  if (!profile) {
    return (
      <ListMessage icon={UserX} title="Could not load your account" text="Check your connection and try again.">
        <button
          type="button"
          className="cj-btn cj-btn-primary"
          onClick={() => {
            setLoading(true)
            fetchMe()
              .catch(() => undefined)
              .finally(() => setLoading(false))
          }}
        >
          Try again
        </button>
      </ListMessage>
    )
  }

  const p = profile

  function renderSection() {
    switch (activeTab) {
      case "overview":
        return <ProfileOverview profile={p} counts={counts} adminStats={adminStats} steps={steps} twoFactor={twoFactor} onPhotoChange={onPhotoChange} onFocusChosen={chooseFocus} onStep={openStep} />
      case "profile":
        return (
          <PersonalDetails
            form={form}
            profile={p}
            onPhotoChange={onPhotoChange}
            onRequestEmailVerify={handleEmailVerify}
            onChangeEmail={handleChangeEmail}
            onSendPhoneCode={handleSendPhoneCode}
            onConfirmPhoneCode={handleConfirmPhoneCode}
          />
        )
      case "preferences":
        return <JobPreferences form={form} />
      case "resume":
        return (
          <ResumeCard
            resume={resume}
            onChanged={(next) => {
              setResume(next)
              fetchMe().catch(() => undefined)
            }}
            onUseSkills={admin ? undefined : addSkills}
          />
        )
      case "security":
        return <SecurityTab profile={p} twoFactor={twoFactor} backupCodesLeft={backupCodesLeft} onTwoFactorChanged={fetchTwoFactor} sessions={sessions} signIns={signIns} events={events} loading={sessionsLoading} onRefresh={fetchSessions} />
      case "notifications":
        return <NotificationSettings prefs={prefs} loading={prefsLoading} sides={focusSides(p)} onChange={changePrefs} onRetry={fetchPrefs} />
      case "settings":
        return <SettingsPanel admin={admin} />
    }
  }

  const problem = Object.values(errors).find((e) => e?.message)?.message

  return (
    <>
      {activeTab !== "overview" && <h1 className="cj-title mb-5 text-foreground">{TITLES[activeTab]}</h1>}
      {renderSection()}
      {dirty && <SaveBar saving={saving} problem={problem ? String(problem) : undefined} onDiscard={onDiscard} onSave={() => void handleSubmit(onSave)()} />}
    </>
  )
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<AccountSkeleton />}>
      <ProfilePageInner />
    </Suspense>
  )
}
