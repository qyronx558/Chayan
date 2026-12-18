export const PROFILE_TABS = ["overview", "profile", "preferences", "resume", "security", "notifications", "settings"] as const

export type ProfileTab = (typeof PROFILE_TABS)[number]

/** Sections that moved: old links keep working. */
const MOVED: Record<string, ProfileTab> = { data: "settings", activity: "security" }

export function profileTab(param: string | null | undefined): ProfileTab {
  if (!param) return "overview"
  if ((PROFILE_TABS as readonly string[]).includes(param)) return param as ProfileTab
  return MOVED[param] ?? "overview"
}

export const tabHref = (tab: ProfileTab) => (tab === "overview" ? "/profile" : `/profile?tab=${tab}`)
