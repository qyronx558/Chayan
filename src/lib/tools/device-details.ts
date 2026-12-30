"use client"

import { useSyncExternalStore } from "react"
import { z } from "zod"
import { isIsoDay } from "@/lib/tools/age"
import { CATEGORIES, STUDY_LEVELS, type Category, type StudyLevel } from "@/lib/tools/person"

/**
 * Details typed into a tool, shared by all tools in this tab. They are written to
 * the device only after "Remember on this device" is ticked, and never sent anywhere.
 */
const STORAGE_KEY = "ChayanJobs_toolDetails"

const values = <T extends string>(options: readonly { value: T }[]) => options.map((option) => option.value) as [T, ...T[]]

const detailsSchema = z.object({
  birth: z.string().refine((value) => value === "" || isIsoDay(value)).catch(""),
  category: z.enum(values<Category>(CATEGORIES)),
  hasDisability: z.boolean(),
  isExServiceman: z.boolean(),
  study: z.enum(["", ...values<StudyLevel>(STUDY_LEVELS)]),
  state: z.string(),
})

export type ToolDetails = z.infer<typeof detailsSchema>

interface Store {
  details: ToolDetails
  isRemembered: boolean
}

const EMPTY: ToolDetails = { birth: "", category: "UR", hasDisability: false, isExServiceman: false, study: "", state: "" }
const EMPTY_STORE: Store = { details: EMPTY, isRemembered: false }

let store: Store | null = null
const listeners = new Set<() => void>()

function readDevice(): Store {
  try {
    const saved = detailsSchema.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"))
    return saved.success ? { details: saved.data, isRemembered: true } : EMPTY_STORE
  } catch {
    return EMPTY_STORE
  }
}

function writeDevice({ details, isRemembered }: Store) {
  try {
    if (isRemembered) localStorage.setItem(STORAGE_KEY, JSON.stringify(details))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage is blocked: the details last until the tab is closed.
  }
}

const current = () => (store ??= readDevice())

function save(next: Store) {
  store = next
  writeDevice(next)
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const updateDetails = (patch: Partial<ToolDetails>) => save({ ...current(), details: { ...current().details, ...patch } })
export const rememberDetails = (isRemembered: boolean) => save({ ...current(), isRemembered })
export const clearDetails = () => save(EMPTY_STORE)

export function useToolDetails(): Store {
  return useSyncExternalStore(subscribe, current, () => EMPTY_STORE)
}

/** Profile wording to study level. "Engineering", "Medical", "Law" and "Other" can mean several levels, so the visitor picks. */
const PROFILE_STUDY: Record<string, StudyLevel> = {
  "10th Pass": "class10",
  "12th Pass": "class12",
  ITI: "iti",
  Diploma: "diploma",
  Graduate: "graduate",
  "Post Graduate": "postgraduate",
}

export function detailsFromProfile(profile: { dateOfBirth?: string | null; qualification?: string | null }): Partial<ToolDetails> {
  const birth = profile.dateOfBirth?.slice(0, 10) ?? ""
  const study = PROFILE_STUDY[profile.qualification ?? ""]
  return { ...(isIsoDay(birth) && { birth }), ...(study && { study }) }
}
