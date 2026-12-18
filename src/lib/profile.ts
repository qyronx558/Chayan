export type ProfileRole = "USER" | "ADMIN" | "SUPER_ADMIN"

export interface ProfileRecord {
  id: string
  name: string | null
  email: string
  emailVerifiedAt: string | null
  phone: string | null
  phoneVerifiedAt: string | null
  avatarUrl: string | null
  resumeUrl: string | null
  resumeFileName: string | null
  resumeFileSize: number | null
  resumeUpdatedAt: string | null
  language: string
  qualification: string | null
  dateOfBirth: string | null
  preferredStates: string[]
  interestedCategories: string[]
  govInterest: CareerInterest | null
  privateInterest: CareerInterest | null
  headline: string | null
  experienceYears: number | null
  expectedSalary: number | null
  skills: string[]
  preferredCities: string[]
  workModes: string[]
  jobTypes: string[]
  role: ProfileRole
  signInMethod: "Password" | "Google"
  memberSince: string
  passwordChangedAt: string | null
  twoFactorEnabled: boolean
  editableSections: string[]
  preferences: Record<string, boolean | string>
}

export type CareerInterest = "active" | "open" | "paused"

export interface ProfileCounts {
  applications: number
  privateApplications: number
  bookmarks: number
  savedJobs: number
  comments: number
}

export interface StrengthStep {
  key: string
  label: string
  done: boolean
  actionLabel?: string
  targetTab?: string
  targetAnchor?: string
  /** Leaves the profile instead of opening one of its sections. */
  href?: string
}

export const PROFILE_LANGUAGES = ["English", "Hindi", "Tamil", "Telugu", "Bengali"] as const

export const PROFILE_QUALIFICATIONS = [
  "10th Pass",
  "12th Pass",
  "ITI",
  "Diploma",
  "Graduate",
  "Post Graduate",
  "Engineering",
  "Medical",
  "Law",
  "Other",
] as const

export const PROFILE_CATEGORIES = [
  "Central Govt",
  "State Govt",
  "Bank",
  "Railway",
  "Defence",
  "Teaching",
  "Police",
  "Engineering",
  "Medical",
  "SSC",
  "UPSC",
  "Court",
] as const

export const WORK_MODES = [
  { value: "REMOTE", label: "Remote" },
  { value: "HYBRID", label: "Hybrid" },
  { value: "ONSITE", label: "Office" },
] as const

export const JOB_TYPES = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "CONTRACT", label: "Contract" },
] as const

export const SKILL_SUGGESTIONS = [
  "Excel",
  "Tally",
  "Communication",
  "Customer support",
  "Sales",
  "Data entry",
  "Accounting",
  "Python",
  "SQL",
  "Java",
  "React",
  "Digital marketing",
  "Graphic design",
  "Teaching",
  "Nursing",
  "Driving",
] as const

export const CITY_SUGGESTIONS = [
  "Anywhere",
  "Bengaluru",
  "Hyderabad",
  "Pune",
  "Mumbai",
  "Delhi NCR",
  "Chennai",
  "Kolkata",
  "Ahmedabad",
  "Jaipur",
  "Lucknow",
  "Kochi",
] as const

const INTEREST_RANK: Record<CareerInterest, number> = { active: 2, open: 1, paused: 0 }

export function interestRank(v: CareerInterest | null | undefined): number {
  return v ? INTEREST_RANK[v] : 1
}

export function ageOn(dateOfBirth: string | null | undefined, on: Date): { years: number; months: number } | null {
  if (!dateOfBirth) return null
  const dob = new Date(dateOfBirth)
  if (isNaN(dob.getTime()) || dob > on) return null
  let months = (on.getFullYear() - dob.getFullYear()) * 12 + (on.getMonth() - dob.getMonth())
  if (on.getDate() < dob.getDate()) months -= 1
  return { years: Math.floor(months / 12), months: months % 12 }
}

export function lakhsFromRupees(v: number | null | undefined): string {
  if (v == null) return ""
  return String(Math.round((v / 100000) * 10) / 10)
}

export function rupeesFromLakhs(v: string): number | null {
  const n = parseFloat(v)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100000) : null
}

export type JobFocus = "government" | "private" | "both"

type Interests = Pick<ProfileRecord, "govInterest" | "privateInterest">

/** What the member looks for, or null while they have not said (or paused both). */
export function jobFocus({ govInterest, privateInterest }: Interests): JobFocus | null {
  if (!govInterest && !privateInterest) return null
  const government = govInterest !== "paused"
  const company = privateInterest !== "paused"
  if (government && company) return "both"
  if (government) return "government"
  return company ? "private" : null
}

/** The interests to store for a choice. */
export function interestsFor(focus: JobFocus): Interests {
  return {
    govInterest: focus === "private" ? "paused" : "active",
    privateInterest: focus === "government" ? "paused" : "active",
  }
}

/** Sides to show, the one the member leans on first. Until they choose, both. */
export function focusSides(interests: Interests): ("government" | "private")[] {
  const focus = jobFocus(interests)
  if (focus === "government" || focus === "private") return [focus]
  return interestRank(interests.privateInterest) > interestRank(interests.govInterest) ? ["private", "government"] : ["government", "private"]
}

export function isAdminRole(role: string | null | undefined): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN"
}

export function roleLabel(role: string | null | undefined): string {
  if (role === "SUPER_ADMIN") return "Super Admin"
  if (role === "ADMIN") return "Admin"
  return "Member"
}

export function initialsFor(name: string | null | undefined, email: string | null | undefined): string {
  if (name && name.trim().length > 0) {
    return name
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .slice(0, 2)
      .join("")
      .toUpperCase()
  }
  if (email && email.length > 0) return email[0].toUpperCase()
  return "U"
}

type CountsLike = { applications: number; privateApplications?: number; bookmarks: number; comments: number }

export function buildStrengthSteps(profile: ProfileRecord | null, counts: CountsLike): StrengthStep[] {
  if (!profile) return []
  const hasName = !!profile.name && profile.name.trim().length >= 2
  const emailVerified = !!profile.emailVerifiedAt
  const phoneVerified = !!profile.phoneVerifiedAt
  const hasAvatar = !!profile.avatarUrl
  const hasResume = !!profile.resumeUrl || !!profile.resumeFileName
  const hasGovPath = !!profile.qualification && (profile.preferredStates.length > 0 || profile.interestedCategories.length > 0)
  const hasPrivatePath = profile.experienceYears !== null && profile.skills.length > 0
  const steps: StrengthStep[] = [
    { key: "name", label: "Add your full name", done: hasName, actionLabel: "Add", targetTab: "profile", targetAnchor: "profile-name" },
    { key: "email", label: "Verify your email", done: emailVerified, actionLabel: "Verify", targetTab: "profile", targetAnchor: "profile-email" },
    { key: "phone", label: "Verify your mobile number", done: phoneVerified, actionLabel: "Verify", targetTab: "profile", targetAnchor: "profile-phone" },
    { key: "avatar", label: "Add a profile photo", done: hasAvatar, actionLabel: "Add", targetTab: "profile", targetAnchor: "profile-avatar" },
  ]
  // Only ask for what fits the jobs this member looks for.
  const sides = focusSides(profile)
  if (!isAdminRole(profile.role)) {
    if (sides.includes("government")) steps.push({ key: "gov-path", label: "Add your qualification and states", done: hasGovPath, actionLabel: "Add", targetTab: "preferences", targetAnchor: "path-gov" })
    if (sides.includes("private")) steps.push({ key: "private-path", label: "Add your experience and skills", done: hasPrivatePath, actionLabel: "Add", targetTab: "preferences", targetAnchor: "path-private" })
  }
  if (sides.includes("private")) steps.push({ key: "resume", label: "Upload your resume", done: hasResume, actionLabel: "Upload", targetTab: "resume", targetAnchor: "resume-card" })
  steps.push({
    key: "tracker",
    label: "Track your first application",
    done: counts.applications + (counts.privateApplications ?? 0) >= 1,
    actionLabel: "Browse jobs",
    href: sides[0] === "private" ? "/private-jobs" : "/jobs",
  })
  return steps
}

export function strengthFromSteps(steps: StrengthStep[]): { pct: number; done: number; total: number } {
  const total = steps.length
  const done = steps.filter((s) => s.done).length
  return { pct: total === 0 ? 0 : Math.round((done / total) * 100), done, total }
}

export function normalizeProfileResponse(raw: Record<string, unknown>): ProfileRecord | null {
  if (!raw || typeof raw !== "object") return null
  const get = (k: string): unknown => (raw as Record<string, unknown>)[k]
  const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null)
  const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [])
  const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null)
  const interest = (v: unknown): CareerInterest | null => (v === "active" || v === "open" || v === "paused" ? v : null)
  const email = typeof get("email") === "string" ? (get("email") as string) : ""
  if (!email) return null
  const emailVerifiedAt = str(get("emailVerifiedAt")) ?? str(get("emailVerified"))
  const phoneVerifiedAt = str(get("phoneVerifiedAt"))
  const avatarUrl = str(get("avatarUrl")) ?? str(get("image"))
  const resumeUrl = str(get("resumeUrl"))
  const resume = get("resume") as Record<string, unknown> | null | undefined
  return {
    id: typeof get("id") === "string" ? (get("id") as string) : "",
    name: typeof get("name") === "string" ? (get("name") as string) : null,
    email,
    emailVerifiedAt,
    phone: typeof get("phone") === "string" ? (get("phone") as string) : null,
    phoneVerifiedAt,
    avatarUrl,
    resumeUrl: resumeUrl ?? (resume && typeof resume["url"] === "string" ? (resume["url"] as string) : null),
    resumeFileName: str(get("resumeFileName")) ?? (resume && typeof resume["fileName"] === "string" ? (resume["fileName"] as string) : null),
    resumeFileSize: typeof get("resumeFileSize") === "number" ? (get("resumeFileSize") as number) : resume && typeof resume["fileSize"] === "number" ? (resume["fileSize"] as number) : null,
    resumeUpdatedAt: str(get("resumeUpdatedAt")) ?? (resume && typeof resume["updatedAt"] === "string" ? (resume["updatedAt"] as string) : null),
    language: typeof get("language") === "string" && (get("language") as string).length > 0 ? (get("language") as string) : "English",
    qualification: typeof get("qualification") === "string" ? (get("qualification") as string) : null,
    dateOfBirth: str(get("dateOfBirth")),
    preferredStates: strArr(get("preferredStates")),
    interestedCategories: strArr(get("interestedCategories")),
    govInterest: interest(get("govInterest")),
    privateInterest: interest(get("privateInterest")),
    headline: str(get("headline")),
    experienceYears: num(get("experienceYears")),
    expectedSalary: num(get("expectedSalary")),
    skills: strArr(get("skills")),
    preferredCities: strArr(get("preferredCities")),
    workModes: strArr(get("workModes")),
    jobTypes: strArr(get("jobTypes")),
    role: get("role") === "ADMIN" || get("role") === "SUPER_ADMIN" ? (get("role") as ProfileRole) : "USER",
    signInMethod: get("signInMethod") === "Google" ? "Google" : "Password",
    memberSince: typeof get("memberSince") === "string" ? (get("memberSince") as string) : typeof get("createdAt") === "string" ? (get("createdAt") as string) : new Date().toISOString(),
    passwordChangedAt: str(get("passwordChangedAt")),
    twoFactorEnabled: get("twoFactorEnabled") === true,
    editableSections: strArr(get("editableSections")),
    preferences: typeof get("preferences") === "object" && get("preferences") !== null ? (get("preferences") as Record<string, boolean | string>) : {},
  }
}
