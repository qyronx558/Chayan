"use client"

import { useState } from "react"
import { Notice } from "@/components/ui/notice"
import { Field, SelectInput, TextInput, ToolButton, ToolColumns } from "@/components/tools/fields"
import { SourceNote } from "@/components/tools/verdict"
import { useToday } from "@/hooks/useToday"
import { formatMarks, PAPERS, penaltyOf, scorePart, totalScore, type Paper, type PartScore } from "@/lib/tools/marks"

const OWN = "own"
const EXAMS = [...new Set(PAPERS.map((paper) => paper.exam))]

type Entry = { right: string; wrong: string }
const EMPTY: Entry = { right: "", wrong: "" }

const whole = (text: string) => text.replace(/\D/g, "").slice(0, 3)
const decimal = (text: string) => text.replace(/[^\d.]/g, "").slice(0, 5)

interface OwnScheme {
  questions: string
  each: string
  penalty: string
}

function ownPaper({ questions, each, penalty }: OwnScheme): Omit<Paper, "source" | "exam" | "id"> | null {
  const [count, marks, lost] = [Number(questions), Number(each), Number(penalty)]
  if (!(count > 0) || !(marks > 0) || !(lost >= 0)) return null
  return { name: "Your paper", parts: [{ name: "Whole paper", questions: count, marks: count * marks }], penalty: { marks: lost } }
}

function OwnFields({ scheme, onChange }: { scheme: OwnScheme; onChange: (scheme: OwnScheme) => void }) {
  const fields = [
    { key: "questions", label: "Number of questions", clean: whole },
    { key: "each", label: "Marks for a right answer", clean: decimal },
    { key: "penalty", label: "Marks lost for a wrong answer", clean: decimal },
  ] as const
  return fields.map(({ key, label, clean }) => (
    <Field key={key} label={label}>
      {(props) => <TextInput {...props} inputMode="decimal" value={scheme[key]} onChange={(event) => onChange({ ...scheme, [key]: clean(event.target.value) })} />}
    </Field>
  ))
}

function AnswerTable({ scores, entries, onChange }: { scores: PartScore[]; entries: Entry[]; onChange: (index: number, entry: Entry) => void }) {
  return (
    <div className="cj-card p-5 sm:p-6">
      <table className="w-full table-fixed text-[0.9375rem]">
        <caption className="sr-only">Right and wrong answers in each part</caption>
        <thead>
          <tr className="text-sm text-muted-foreground">
            <th scope="col" className="w-[40%] pb-3 text-left font-semibold">Part</th>
            <th scope="col" className="pb-3 text-left font-semibold">Right</th>
            <th scope="col" className="pb-3 pl-2 text-left font-semibold">Wrong</th>
            <th scope="col" className="pb-3 text-right font-semibold">Marks</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {scores.map(({ part, score, isTooMany }, index) => (
            <tr key={part.name}>
              <th scope="row" className="py-3 pr-3 text-left font-medium text-foreground">
                {part.name}
                <span className={isTooMany ? "block text-[0.8125rem] font-medium text-ap-bad" : "block text-[0.8125rem] font-normal text-muted-foreground"}>
                  {isTooMany ? `Only ${part.questions} questions` : `${part.questions} questions${part.isQualifying ? ", qualifying" : ""}`}
                </span>
              </th>
              {(["right", "wrong"] as const).map((kind) => (
                <td key={kind} className={kind === "wrong" ? "py-3 pl-2" : "py-3"}>
                  <TextInput inputMode="numeric" aria-label={`${part.name}, ${kind}`} aria-invalid={isTooMany || undefined} placeholder="0" value={entries[index]?.[kind] ?? ""} onChange={(event) => onChange(index, { ...EMPTY, ...entries[index], [kind]: whole(event.target.value) })} />
                </td>
              ))}
              <td className="py-3 pl-2 text-right font-semibold tabular-nums">{isTooMany ? "–" : formatMarks(score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ScorePanel({ scores }: { scores: PartScore[] }) {
  const total = totalScore(scores)
  const facts = [
    { label: "Lost to wrong answers", value: formatMarks(total.lost) },
    { label: "Left blank", value: String(total.skipped) },
    { label: "Accuracy", value: total.accuracy === null ? "–" : `${formatMarks(total.accuracy * 100)}%` },
  ]
  return (
    <div className="tool-solid p-6 sm:p-7">
      <div role="status">
        <p className="font-medium">Marks after negative marking</p>
        <p className="mt-1 text-5xl font-bold leading-tight tracking-tight tabular-nums sm:text-6xl">
          {formatMarks(total.score)} <span className="text-xl font-semibold tracking-normal">out of {formatMarks(total.maximum)}</span>
        </p>
      </div>
      <dl className="mt-5 grid gap-2 border-t pt-4 sm:grid-cols-3 sm:gap-6">
        {facts.map(({ label, value }) => (
          <div key={label} className="flex items-baseline justify-between gap-3 sm:block">
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="text-lg font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function SchemeNote({ paper }: { paper: Pick<Paper, "parts" | "penalty"> }) {
  const penalties = [...new Set(paper.parts.map((part) => formatMarks(penaltyOf(paper.penalty, part))))]
  const rule = "marks" in paper.penalty ? `A wrong answer costs ${penalties[0]} marks.` : "A wrong answer costs one fourth of that question's marks."
  return <p className="text-sm leading-relaxed text-muted-foreground">{rule} A blank answer costs nothing.</p>
}

export default function MarksCalculatorClient() {
  const today = useToday()
  const [paperId, setPaperId] = useState(PAPERS[0].id)
  const [scheme, setScheme] = useState<OwnScheme>({ questions: "100", each: "1", penalty: "0.25" })
  const [entries, setEntries] = useState<Entry[]>([])

  const official = PAPERS.find((entry) => entry.id === paperId)
  const paper = official ?? ownPaper(scheme)
  const scores = paper?.parts.map((part, index) => scorePart(part, paper.penalty, { right: Number(entries[index]?.right ?? 0), wrong: Number(entries[index]?.wrong ?? 0) })) ?? []
  const isTooMany = scores.some((score) => score.isTooMany)

  function changeEntry(index: number, entry: Entry) {
    setEntries(scores.map((_, position) => (position === index ? entry : (entries[position] ?? EMPTY))))
  }

  return (
    <ToolColumns
      inputsLabel="Choose the paper"
      inputs={
        <>
          <Field label="Paper">
            {(props) => (
              <SelectInput {...props} value={paperId} onChange={(event) => { setPaperId(event.target.value); setEntries([]) }}>
                {EXAMS.map((exam) => (
                  <optgroup key={exam} label={exam}>
                    {PAPERS.filter((entry) => entry.exam === exam).map(({ id, name }) => (
                      <option key={id} value={id}>
                        {exam} {name}
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value={OWN}>Another exam</option>
              </SelectInput>
            )}
          </Field>
          {!official && <OwnFields scheme={scheme} onChange={setScheme} />}
          {paper && <SchemeNote paper={paper} />}
          {official && <SourceNote source={official.source} today={today} />}
        </>
      }
    >
      <div className="space-y-5">
        {paper ? (
          <>
            {isTooMany ? <Notice tone="warn">Right and wrong answers together are more than the questions in a part. Correct it to see your marks.</Notice> : <ScorePanel scores={scores} />}
            <AnswerTable scores={scores} entries={entries} onChange={changeEntry} />
            {entries.length > 0 && (
              <ToolButton look="ghost" className="-ml-5" onClick={() => setEntries([])}>
                Clear answers
              </ToolButton>
            )}
          </>
        ) : (
          <Notice tone="info">Type the number of questions and the marks for each to continue.</Notice>
        )}
      </div>
    </ToolColumns>
  )
}
