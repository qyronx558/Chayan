"use client"

import { useState, type KeyboardEvent } from "react"
import type { UseFormReturn } from "react-hook-form"
import { Layers, X, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { AccountSection, Field, SelectBox } from "@/components/account/ui"
import { JOB_SIDES } from "@/components/account/sides"
import {
  ageOn,
  CITY_SUGGESTIONS,
  focusSides,
  interestsFor,
  JOB_TYPES,
  jobFocus,
  lakhsFromRupees,
  PROFILE_CATEGORIES,
  PROFILE_QUALIFICATIONS,
  rupeesFromLakhs,
  SKILL_SUGGESTIONS,
  WORK_MODES,
  type JobFocus,
} from "@/lib/profile"
import { INDIAN_STATES_28 } from "@/lib/states"
import type { ProfileUpdateInput } from "@/lib/profile-schemas"

type Form = UseFormReturn<ProfileUpdateInput>

const CHANGED = { shouldDirty: true, shouldValidate: true } as const
const FEW_STATES = 10

const FOCUS_OPTIONS: { value: JobFocus; label: string; icon: LucideIcon; tint?: string }[] = [
  { value: "government", label: "Government jobs", icon: JOB_SIDES.government.icon, tint: JOB_SIDES.government.tint },
  { value: "private", label: "Private jobs", icon: JOB_SIDES.private.icon, tint: JOB_SIDES.private.tint },
  { value: "both", label: "Both", icon: Layers },
]

const toggleIn = <T extends string>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

/** One choice that decides which details we ask for and what the overview shows. */
export function FocusPicker({ value, onChange }: { value: JobFocus | null; onChange: (focus: JobFocus) => void }) {
  return (
    <fieldset>
      <legend className="sr-only">What are you looking for?</legend>
      <div className="grid gap-2.5 sm:grid-cols-3">
        {FOCUS_OPTIONS.map(({ value: option, label, icon: Icon, tint }) => (
          <label
            key={option}
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] border px-3.5 transition-colors hover:bg-[var(--cj-surface-2)] has-[:checked]:!border-foreground has-[:checked]:shadow-[inset_0_0_0_1px_var(--color-ink)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
          >
            <input type="radio" name="job-focus" className="sr-only" checked={value === option} onChange={() => onChange(option)} />
            <span data-tint={tint} aria-hidden className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border", tint ? "cj-tint" : "bg-[var(--cj-surface-2)]")}>
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </span>
            <span className="font-semibold text-foreground">{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function setFocus(form: Form, focus: JobFocus) {
  const { govInterest, privateInterest } = interestsFor(focus)
  form.setValue("govInterest", govInterest, CHANGED)
  form.setValue("privateInterest", privateInterest, CHANGED)
}

export function JobPreferences({ form }: { form: Form }) {
  const interests = { govInterest: form.watch("govInterest") ?? null, privateInterest: form.watch("privateInterest") ?? null }
  const focus = jobFocus(interests)

  return (
    <div className="space-y-5">
      <AccountSection title="What are you looking for?" text="We only ask for what fits. Switch any time, nothing is lost.">
        <FocusPicker value={focus} onChange={(next) => setFocus(form, next)} />
      </AccountSection>
      {focusSides(interests).map((side) => (side === "government" ? <GovernmentDetails key={side} form={form} /> : <PrivateDetails key={side} form={form} />))}
    </div>
  )
}

function GovernmentDetails({ form }: { form: Form }) {
  const { register, watch, setValue } = form
  const states = watch("preferredStates") ?? []
  const categories = watch("interestedCategories") ?? []
  const [allStates, setAllStates] = useState(false)
  const shown = allStates ? [...new Set([...INDIAN_STATES_28, ...states])] : [...new Set([...states, ...INDIAN_STATES_28.slice(0, FEW_STATES)])]

  return (
    <AccountSection id="path-gov" side="government" title="Government jobs">
      <div className="space-y-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="gov-qualification" label="Highest qualification">
            <SelectBox id="gov-qualification" {...register("qualification")}>
              <option value="">Select</option>
              {PROFILE_QUALIFICATIONS.map((q) => (
                <option key={q}>{q}</option>
              ))}
            </SelectBox>
          </Field>
          <Field id="gov-birth" label="Date of birth" hint={<AgeHint dateOfBirth={watch("dateOfBirth") ?? ""} />}>
            <input id="gov-birth" type="date" className="cj-field" aria-describedby="gov-birth-note" {...register("dateOfBirth")} />
          </Field>
        </div>
        <ChipGroup label="Departments" options={PROFILE_CATEGORIES.map((c) => ({ value: c, label: c }))} value={categories} onToggle={(v) => setValue("interestedCategories", toggleIn(categories, v), CHANGED)} />
        <div>
          <ChipGroup label="States" hint="Choose none for all of India." options={shown.map((s) => ({ value: s, label: s }))} value={states} onToggle={(v) => setValue("preferredStates", toggleIn(states, v), CHANGED)} />
          <button type="button" className="cj-link mt-1 min-h-11" aria-expanded={allStates} onClick={() => setAllStates((v) => !v)}>
            {allStates ? "Show fewer" : `Show all ${INDIAN_STATES_28.length} states`}
          </button>
        </div>
      </div>
    </AccountSection>
  )
}

function AgeHint({ dateOfBirth }: { dateOfBirth: string }) {
  const now = new Date()
  const nextYear = new Date(now.getFullYear() + 1, 0, 1)
  const today = ageOn(dateOfBirth, now)
  const then = ageOn(dateOfBirth, nextYear)
  if (!today || !then) return "Used to check age limits."
  return `${today.years} today, ${then.years} on 1 January ${nextYear.getFullYear()}.`
}

const EXPERIENCE = [
  { value: "0", label: "Fresher" },
  ...Array.from({ length: 50 }, (_, i) => ({ value: String(i + 1), label: i === 0 ? "1 year" : `${i + 1} years` })),
]

function PrivateDetails({ form }: { form: Form }) {
  const { register, watch, setValue, formState } = form
  const experience = watch("experienceYears") ?? null
  const skills = watch("skills") ?? []
  const cities = watch("preferredCities") ?? []
  const modes = watch("workModes") ?? []
  const types = watch("jobTypes") ?? []
  const salary = watch("expectedSalary") ?? null
  // Keeps "4." while typing, yet follows the form after a discard.
  const [draft, setDraft] = useState(() => lakhsFromRupees(salary))
  const salaryText = (draft ? rupeesFromLakhs(draft) : null) === salary ? draft : lakhsFromRupees(salary)
  const errors = formState.errors

  return (
    <AccountSection id="path-private" side="private" title="Private jobs">
      <div className="space-y-6">
        <Field id="private-headline" label="Headline" error={errors.headline?.message}>
          <input
            id="private-headline"
            className="cj-field"
            placeholder="B.Com graduate, good with accounts"
            aria-invalid={!!errors.headline}
            aria-describedby={errors.headline ? "private-headline-note" : undefined}
            {...register("headline")}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="private-experience" label="Experience">
            <SelectBox id="private-experience" value={experience ?? ""} onChange={(e) => setValue("experienceYears", e.target.value === "" ? null : Number(e.target.value), CHANGED)}>
              <option value="">Select</option>
              {EXPERIENCE.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </SelectBox>
          </Field>
          <Field id="private-salary" label="Expected salary" hint="Lakh a year. Only you see this." error={errors.expectedSalary?.message}>
            <span className="relative block">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden>
                ₹
              </span>
              <input
                id="private-salary"
                inputMode="decimal"
                className="cj-field !pl-8 tabular-nums"
                placeholder="4.5"
                value={salaryText}
                aria-describedby="private-salary-note"
                onChange={(e) => {
                  const v = e.target.value.replace(/[^\d.]/g, "")
                  setDraft(v)
                  setValue("expectedSalary", v ? rupeesFromLakhs(v) : null, CHANGED)
                }}
              />
            </span>
          </Field>
        </div>
        <TagField id="private-skills" label="Skills" values={skills} onChange={(v) => setValue("skills", v, CHANGED)} suggestions={SKILL_SUGGESTIONS} placeholder="Excel, Tally, Python" max={20} maxLength={40} />
        <TagField id="private-cities" label="Cities" values={cities} onChange={(v) => setValue("preferredCities", v, CHANGED)} suggestions={CITY_SUGGESTIONS} placeholder="Any city" max={10} maxLength={60} />
        <ChipGroup label="Work mode" options={WORK_MODES} value={modes} onToggle={(v) => setValue("workModes", toggleIn(modes, v), CHANGED)} />
        <ChipGroup label="Job type" options={JOB_TYPES} value={types} onToggle={(v) => setValue("jobTypes", toggleIn(types, v), CHANGED)} />
      </div>
    </AccountSection>
  )
}

function ChipGroup<T extends string>({ label, hint, options, value, onToggle }: { label: string; hint?: string; options: readonly { value: T; label: string }[]; value: T[]; onToggle: (v: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="text-sm font-semibold text-foreground">
        {label}
        {hint && <span className="ml-2 font-normal text-muted-foreground">{hint}</span>}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={value.includes(o.value)} onClick={() => onToggle(o.value)} className="cj-chip !h-10">
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function TagField({
  id,
  label,
  values,
  onChange,
  suggestions,
  placeholder,
  max,
  maxLength,
}: {
  id: string
  label: string
  values: string[]
  onChange: (next: string[]) => void
  suggestions: readonly string[]
  placeholder: string
  max: number
  maxLength: number
}) {
  const [draft, setDraft] = useState("")
  const taken = new Set(values.map((v) => v.toLowerCase()))
  const full = values.length >= max
  const open = full ? [] : suggestions.filter((s) => !taken.has(s.toLowerCase())).slice(0, 6)

  function add(raw: string) {
    const v = raw.trim().replace(/\s+/g, " ")
    setDraft("")
    if (v && !taken.has(v.toLowerCase()) && !full) onChange([...values, v])
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault()
      add(draft)
    } else if (e.key === "Backspace" && !draft && values.length) {
      onChange(values.slice(0, -1))
    }
  }

  return (
    <Field id={id} label={label} hint={full ? `That is the most you can add (${max}).` : undefined}>
      {values.length > 0 && (
        <ul className="mb-2.5 flex flex-wrap gap-2">
          {values.map((v) => (
            <li key={v} className="inline-flex min-w-0 items-center rounded-full bg-[var(--cj-surface-2)] pl-3.5 text-sm font-medium text-foreground">
              <span className="truncate">{v}</span>
              <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Remove ${v}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        className="cj-field disabled:opacity-60"
        value={draft}
        disabled={full}
        maxLength={maxLength}
        enterKeyHint="done"
        autoComplete="off"
        placeholder={values.length ? "Add another" : placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => add(draft)}
      />
      {open.length > 0 && (
        <div role="group" aria-label={`Suggested ${label.toLowerCase()}`} className="mt-2.5 flex flex-wrap gap-2">
          {open.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="cj-chip !h-9 !border-dashed text-muted-foreground">
              + {s}
            </button>
          ))}
        </div>
      )}
    </Field>
  )
}
