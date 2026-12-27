import { normalizeExternalUrl } from "@/lib/apply-room"
import type { DeadlineState } from "@/lib/job-insights"
import { isApplicationPage, linkWithRole, type OfficialLink } from "./official-links"

export type ApplyMode = "ONLINE" | "OFFLINE" | "EMAIL" | "WALK_IN"

export interface ApplyTargets {
  applyMode: ApplyMode | null
  applyLink: string | null
  applicationEmail: string | null
  officialWebsite: string | null
  officialLinks: OfficialLink[]
}

export type ApplyAction =
  | { kind: "online"; url: string }
  | { kind: "opens-later" }
  | { kind: "form"; url: string }
  | { kind: "email"; email: string }
  | { kind: "walk-in" }
  | { kind: "website"; url: string }

/** The exact application page, or null when only a file or a general page is known. */
export function onlineApplyUrl({ applyMode, applyLink, officialLinks }: Pick<ApplyTargets, "applyMode" | "applyLink" | "officialLinks">): string | null {
  if (applyMode && applyMode !== "ONLINE") return null
  const candidate = [applyLink, linkWithRole(officialLinks, "apply")?.url].find(isApplicationPage)
  return candidate ? normalizeExternalUrl(candidate) : null
}

/** What the main button of a job does. Null when nothing useful can be opened. */
export function resolveApplyAction(job: ApplyTargets, deadline: DeadlineState): ApplyAction | null {
  if (deadline === "closed") return null
  if (job.applyMode === "WALK_IN") return { kind: "walk-in" }
  if (job.applyMode === "EMAIL" && job.applicationEmail) return { kind: "email", email: job.applicationEmail }
  const form = linkWithRole(job.officialLinks, "application-form")
  if (job.applyMode === "OFFLINE" && form) return { kind: "form", url: form.url }
  const online = onlineApplyUrl(job)
  if (deadline === "upcoming" && (online || job.applyMode === "ONLINE")) return { kind: "opens-later" }
  if (online) return { kind: "online", url: online }
  const website = normalizeExternalUrl(job.officialWebsite) ?? linkWithRole(job.officialLinks, "website")?.url
  return website ? { kind: "website", url: website } : null
}
