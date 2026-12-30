"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { describeWindow } from "@/components/tools/ExamMatches"
import { DateInput, EmptyResult, Field, SelectInput, TextInput, ToolColumns } from "@/components/tools/fields"
import { BirthField, DetailsPrivacy, GroupFields, useBirth } from "@/components/tools/PersonFields"
import { SourceNote, VerdictLabel } from "@/components/tools/verdict"
import { useToday } from "@/hooks/useToday"
import { ageOn, birthWindow, formatDay, isInWindow, isIsoDay, lastDayBelow, type Age, type BirthWindow, type IsoDay } from "@/lib/tools/age"
import { useToolDetails } from "@/lib/tools/device-details"
import { EXAM_RULES, examWindow, relaxationYears, type AgeGroup, type ExamRule } from "@/lib/tools/exam-rules"
import type { Verdict } from "@/lib/tools/person"

const JUST_AGE = ""
const OWN_LIMITS = "own"
const MAX_LIMIT = 99

interface Limits {
  window: BirthWindow
  min: number | null
  /** Upper limit with the extra years added. */
  max: number | null
  rule: ExamRule | null
}

const unitOf = (count: number, unit: string) => (count === 1 ? unit : `${unit}s`)

function readAge(text: string): number | null {
  const value = Number(text)
  return text && Number.isInteger(value) && value > 0 && value <= MAX_LIMIT ? value : null
}

function ownLimits(minText: string, maxText: string, extraText: string, on: IsoDay): Limits | null {
  const [min, max] = [readAge(minText), readAge(maxText)]
  if (min === null && max === null) return null
  const upper = max === null ? null : max + (readAge(extraText) ?? 0)
  return { window: birthWindow(min, upper, on), min, max: upper, rule: null }
}

const examLimits = (rule: ExamRule, group: AgeGroup): Limits => ({ window: examWindow(rule, group), min: rule.minAge, max: rule.maxAge + relaxationYears(rule, group), rule })

/** On the last birthday the wording of the notice decides: SSC and IBPS say no, some departments say yes. */
function limitVerdict(birth: IsoDay, on: IsoDay, { window, max, rule }: Limits, isExServiceman: boolean): { verdict: Verdict; text: string } {
  if (isInWindow(birth, window)) return { verdict: "fits", text: "Your age is within the limit" }
  if (window.to !== null && birth > window.to) return { verdict: "no", text: "You are below the minimum age" }
  if (!rule && ageOn(birth, on)?.years === max) return { verdict: "check", text: `You have turned ${max} but not ${Number(max) + 1}. Most notices do not allow this, some do` }
  if (isExServiceman) return { verdict: "check", text: "You are over this limit, but ex-servicemen get extra years. See the notice" }
  return { verdict: "no", text: "You are over the upper age limit" }
}

function LimitResult({ birth, on, limits, isExServiceman, today }: { birth: IsoDay; on: IsoDay; limits: Limits; isExServiceman: boolean; today: string }) {
  const { verdict, text } = limitVerdict(birth, on, limits, isExServiceman)
  return (
    <div className="cj-card p-5 sm:p-6">
      <VerdictLabel verdict={verdict}>
        {text}
      </VerdictLabel>
      <AgeScale birth={birth} on={on} min={limits.min} max={limits.max} />
      <dl className="mt-5 divide-y">
        <Row label="Birth dates allowed" value={describeWindow(limits.window)} />
        {limits.max !== null && <Row label={`Last day you are under ${limits.max}`} value={formatDay(lastDayBelow(birth, limits.max))} />}
      </dl>
      {limits.rule && (
        <>
          <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted-foreground">
            {limits.rule.exam}
            {limits.rule.posts && ` (${limits.rule.posts})`}: {limits.rule.minAge} to {limits.rule.maxAge} years, up to {limits.max} for your category. {limits.rule.note}
          </p>
          <SourceNote source={limits.rule.source} today={today} className="mt-2" />
        </>
      )}
    </div>
  )
}

/** Where the age sits against the limits. The words around it say the same. */
function AgeScale({ birth, on, min, max }: { birth: IsoDay; on: IsoDay; min: number | null; max: number | null }) {
  const age = ageOn(birth, on)
  if (!age || min === null || max === null || min >= max) return null
  const exact = age.years + (age.months + age.days / 31) / 12
  const [start, end] = [Math.min(min, age.years) - 3, Math.max(max, age.years + 1) + 3]
  const at = (value: number) => `${((value - start) / (end - start)) * 100}%`
  return (
    <div className="mt-7 pb-7 pt-6" aria-hidden>
      <div className="relative h-3 rounded-full bg-[var(--cj-surface-2)]">
        <div className="absolute inset-y-0 rounded-full bg-[var(--tool-line)]" style={{ left: at(min), right: `calc(100% - ${at(max)})` }} />
        {[min, max].map((limit) => (
          <span key={limit} className="absolute top-5 -translate-x-1/2 text-[0.8125rem] font-semibold tabular-nums text-muted-foreground" style={{ left: at(limit) }}>
            {limit}
          </span>
        ))}
        <span className="absolute -top-1 h-5 w-5 -translate-x-1/2 rounded-full border-4 border-[var(--tool)] bg-white" style={{ left: at(exact) }} />
        <span className="absolute -top-7 -translate-x-1/2 text-[0.8125rem] font-bold text-foreground" style={{ left: at(exact) }}>
          You
        </span>
      </div>
    </div>
  )
}

function AgeTiles({ age, day }: { age: Age; day: IsoDay }) {
  const parts = [
    { count: age.years, unit: "year" },
    { count: age.months, unit: "month" },
    { count: age.days, unit: "day" },
  ]
  return (
    <div role="status" className="tool-solid p-6 sm:p-7">
      <p className="font-medium">Your age on {formatDay(day)}</p>
      <p className="mt-4 grid grid-cols-3 divide-x divide-white/30">
        {parts.map(({ count, unit }) => (
          <span key={unit} className="px-4 first:pl-0 sm:px-6">
            <span className="block text-4xl font-bold leading-none tabular-nums tracking-tight sm:text-5xl">{count}</span>{" "}
            <span className="mt-1.5 block text-sm font-semibold">{unitOf(count, unit)}</span>
          </span>
        ))}
      </p>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-6 gap-y-0.5 py-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  )
}

function NumberField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field label={label} className="min-w-0">
      {(props) => <TextInput {...props} inputMode="numeric" maxLength={2} value={value} onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))} />}
    </Field>
  )
}

export default function AgeCalculatorClient() {
  const today = useToday()
  const birth = useBirth(today)
  const { details } = useToolDetails()
  const [compare, setCompare] = useState(JUST_AGE)
  const [pickedDay, setPickedDay] = useState("")
  const [own, setOwn] = useState({ min: "", max: "", extra: "" })

  const rule = EXAM_RULES.find((exam) => exam.id === compare)
  const day = rule?.ageOn ?? (pickedDay || today)
  const age = birth && isIsoDay(day) ? ageOn(birth, day) : null
  const limits = rule ? examLimits(rule, details) : compare === OWN_LIMITS && isIsoDay(day) ? ownLimits(own.min, own.max, own.extra, day) : null

  return (
    <ToolColumns
      inputsLabel="Dates and limits"
      inputs={
        <>
          <BirthField today={today} />
          <Field label="Check against">
            {(props) => (
              <SelectInput {...props} value={compare} onChange={(event) => setCompare(event.target.value)}>
                <option value={JUST_AGE}>Just show my age</option>
                <option value={OWN_LIMITS}>Limits I type from a notice</option>
                <optgroup label="Exams, from the official notice">
                  {EXAM_RULES.map(({ id, exam, posts, cycle, minAge, maxAge }) => (
                    <option key={id} value={id}>
                      {exam} {cycle}
                      {posts ? `, ${minAge} to ${maxAge} (${posts})` : `, ${minAge} to ${maxAge}`}
                    </option>
                  ))}
                </optgroup>
              </SelectInput>
            )}
          </Field>
          {rule ? (
            <p className="text-[0.9375rem] text-muted-foreground">
              Age is counted on <strong className="text-foreground">{formatDay(rule.ageOn)}</strong>, as the notice says.
            </p>
          ) : (
            <Field label="Age as on" hint="The cut-off date in the notice. Today if you leave it.">
              {(props) => <DateInput {...props} value={day} onChange={(event) => setPickedDay(event.target.value)} />}
            </Field>
          )}
          {compare === OWN_LIMITS && (
            <div className="grid grid-cols-3 divide-x divide-white/30">
              <NumberField label="Minimum" value={own.min} onChange={(min) => setOwn({ ...own, min })} />
              <NumberField label="Maximum" value={own.max} onChange={(max) => setOwn({ ...own, max })} />
              <NumberField label="Extra years" value={own.extra} onChange={(extra) => setOwn({ ...own, extra })} />
            </div>
          )}
          {rule && <GroupFields />}
          <DetailsPrivacy />
        </>
      }
    >
      {age ? (
        <div className="space-y-5">
          <AgeTiles age={age} day={day} />
          {limits && <LimitResult birth={birth} on={day} limits={limits} isExServiceman={details.isExServiceman} today={today} />}
          {compare === OWN_LIMITS && !limits && <p className="text-muted-foreground">Type the minimum or maximum age from the notice to see if you fit.</p>}
          <div className="tool-soft flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div className="min-w-0">
              <p className="text-lg font-bold text-foreground">Which open jobs accept your age?</p>
              <p className="mt-0.5 text-muted-foreground">Your birth date is filled in for you.</p>
            </div>
            <Link href="/tools/eligibility-checker" className="cj-btn tool-btn">
              See jobs that fit
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      ) : (
        <EmptyResult title={birth ? "Choose a later date" : "Add your birth date"}>{birth ? "The date you are checking comes before your birth date." : "You will see your exact age in years, months and days, and whether it is inside an exam's limit."}</EmptyResult>
      )}
    </ToolColumns>
  )
}
