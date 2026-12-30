"use client"

import { FindingList, SourceNote, VerdictLabel } from "@/components/tools/verdict"
import { formatDay, type BirthWindow } from "@/lib/tools/age"
import { EXAM_RULES, examWindow, matchExam, nextCycle, type ExamMatch } from "@/lib/tools/exam-rules"
import type { Person, Verdict } from "@/lib/tools/person"

const ORDER: Verdict[] = ["fits", "check", "no"]

const NOTICE_ANSWER: Record<Verdict, string> = { fits: "you fit", check: "check it", no: "you do not fit" }

const NEXT_ANSWER: Record<Verdict, string> = {
  fits: "you would fit",
  check: "you would need to check the notice",
  no: "you would not fit",
}

export function describeWindow({ from, to }: BirthWindow): string {
  if (from && to) return `Born from ${formatDay(from)} to ${formatDay(to)}`
  if (from) return `Born on or after ${formatDay(from)}`
  return to ? `Born on or before ${formatDay(to)}` : "Any birth date"
}

function ExamRow({ match, person, today }: { match: ExamMatch; person: Person; today: string }) {
  const { rule, findings, verdict, nextVerdict } = match
  return (
    <li className="cj-card flex flex-col p-5">
      <VerdictLabel verdict={verdict} className="self-start">
        {rule.cycle} notice: {NOTICE_ANSWER[verdict]}
      </VerdictLabel>
      <h3 className="mt-3 text-[1.0625rem] font-bold leading-snug text-foreground">{rule.exam}</h3>
      {rule.posts && <p className="mb-1 text-sm text-muted-foreground">{rule.posts}</p>}
      <div className="mb-4 mt-3">
        <FindingList findings={findings} />
      </div>
      <p className="tool-soft px-4 py-3 text-sm leading-relaxed text-foreground">
        If the {nextCycle(rule).cycle} notice keeps the same limits and date, <strong>{NEXT_ANSWER[nextVerdict]}</strong>.
      </p>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        {describeWindow(examWindow(rule, person))}, for your category. {rule.note}
      </p>
      <SourceNote source={rule.source} today={today} className="mt-2" />
    </li>
  )
}

export function ExamMatches({ person, today }: { person: Person; today: string }) {
  const matches = EXAM_RULES.map((rule) => matchExam(rule, person)).sort((a, b) => ORDER.indexOf(a.nextVerdict) - ORDER.indexOf(b.nextVerdict))
  return (
    <div>
      <p className="leading-relaxed text-muted-foreground">
        These are the limits in the latest notice we have read for each exam. Most of these forms have closed, so use them to plan for the next one. Exams whose notice we could not read are not shown.
      </p>
      <ul className="mt-5 grid gap-4 xl:grid-cols-2">
        {matches.map((match) => (
          <ExamRow key={match.rule.id} match={match} person={person} today={today} />
        ))}
      </ul>
    </div>
  )
}
