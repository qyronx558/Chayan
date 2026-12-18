import { Building2, Landmark } from "lucide-react"

/**
 * Government and private job search live in one account. Each keeps its own
 * icon and colour everywhere, so the two are never mixed up.
 */
export const JOB_SIDES = {
  government: { label: "Government", icon: Landmark, tint: "blue", applications: "/applications", jobs: "/jobs", browse: "Browse government jobs" },
  private: { label: "Private", icon: Building2, tint: "violet", applications: "/private-applications", jobs: "/private-jobs", browse: "Browse private jobs" },
} as const

export type JobSide = keyof typeof JOB_SIDES
