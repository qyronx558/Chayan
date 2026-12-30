"use client"

import type { ReactNode } from "react"
import { ToolButton } from "@/components/tools/fields"
import { SpeedChart } from "@/components/tools/typing/SpeedChart"
import { VerdictLabel } from "@/components/tools/verdict"
import type { ExamTest, Mistake, TypingResult } from "@/lib/tools/typing"
import type { TimeSlice } from "@/lib/tools/typing-session"

export interface FinishedTest extends TypingResult {
  exam: ExamTest | null
  accuracy: number
  /** Speed with wrong keys counted too. */
  rawSpeed: number
  steadiness: number
  rightKeys: number
  wrongKeys: number
  slices: TimeSlice[]
}

const SHOWN_MISTAKES = 24

function Facts({ test }: { test: FinishedTest }) {
  const facts = [
    { label: "Accuracy", value: `${test.accuracy}%`, note: `${test.rightKeys} right keys, ${test.wrongKeys} wrong` },
    { label: "Speed with mistakes", value: String(test.rawSpeed), note: "Every key counted, right or wrong" },
    { label: "Steadiness", value: `${test.steadiness}%`, note: "100% means one even speed" },
    { label: "Key depressions an hour", value: test.keysPerHour.toLocaleString("en-IN"), note: "In correct words only" },
  ]
  return (
    <div role="status" className="tool-solid p-6 sm:p-7">
      <p className="font-medium">Your speed, counting correct words only</p>
      <p className="mt-1 text-5xl font-bold leading-tight tracking-tight tabular-nums sm:text-6xl">
        {test.wordsPerMinute} <span className="text-xl font-semibold tracking-normal">words a minute</span>
      </p>
      <dl className="mt-5 grid gap-x-6 gap-y-4 border-t pt-4 sm:grid-cols-2 lg:grid-cols-4">
        {facts.map(({ label, value, note }) => (
          <div key={label}>
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="text-2xl font-bold tabular-nums">{value}</dd>
            <dd className="text-[0.8125rem] leading-snug">{note}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function ExamVerdict({ exam, keysPerHour }: { exam: ExamTest; keysPerHour: number }) {
  const hasReached = keysPerHour >= exam.targetPerHour
  return (
    <div className="cj-card p-5">
      <VerdictLabel verdict={hasReached ? "fits" : "no"}>{hasReached ? "Speed reached" : "Below the speed asked"}</VerdictLabel>
      <p className="mt-3 text-foreground">
        The notice asks for {exam.targetText}. You typed {keysPerHour.toLocaleString("en-IN")} correct key depressions an hour.
      </p>
      <p className="mt-1 text-sm text-muted-foreground">SSC also has its own way of counting mistakes and a limit on them. This page does not apply those.</p>
    </div>
  )
}

function MistakeText({ expected, typed }: Mistake): ReactNode {
  if (typed === null) return <><b>{expected}</b> <span className="text-muted-foreground">was skipped</span></>
  if (expected === null) return <><b className="break-all">{typed}</b> <span className="text-muted-foreground">was extra</span></>
  return <><b>{expected}</b> <span className="text-muted-foreground">typed as</span> <span className="break-all font-semibold text-ap-bad underline decoration-wavy underline-offset-4">{typed}</span></>
}

function Mistakes({ mistakes, onPractise }: { mistakes: Mistake[]; onPractise: (words: string[]) => void }) {
  const missed = [...new Set(mistakes.flatMap(({ expected }) => expected ?? []))]
  return (
    <section className="cj-card p-5" aria-labelledby="mistakes">
      <h3 id="mistakes" className="text-lg font-bold text-foreground">
        {mistakes.length ? `${mistakes.length} wrong ${mistakes.length === 1 ? "word" : "words"}` : "Every word is right"}
      </h3>
      {mistakes.length > 0 && (
        <ul className="mt-3 grid gap-x-8 gap-y-2 text-foreground sm:grid-cols-2">
          {mistakes.slice(0, SHOWN_MISTAKES).map((mistake, index) => (
            <li key={index}>
              <MistakeText {...mistake} />
            </li>
          ))}
        </ul>
      )}
      {mistakes.length > SHOWN_MISTAKES && <p className="mt-2 text-sm text-muted-foreground">And {mistakes.length - SHOWN_MISTAKES} more.</p>}
      {missed.length > 0 && (
        <ToolButton look="outline" className="mt-4" onClick={() => onPractise(missed)}>
          Practise these words
        </ToolButton>
      )}
    </section>
  )
}

export function TypingResultView({ test, onAgain, onPractise }: { test: FinishedTest; onAgain: () => void; onPractise: (words: string[]) => void }) {
  return (
    <>
      <Facts test={test} />
      <ToolButton onClick={onAgain}>Try another text</ToolButton>
      {test.exam && <ExamVerdict exam={test.exam} keysPerHour={test.keysPerHour} />}
      <SpeedChart slices={test.slices} />
      <Mistakes mistakes={test.mistakes} onPractise={onPractise} />
    </>
  )
}
