"use client"

import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { ChoiceGroup, EmptyResult, Field, TextInput, ToolButton, ToolColumns } from "@/components/tools/fields"
import { SourceNote, VerdictLabel } from "@/components/tools/verdict"
import { useToday } from "@/hooks/useToday"
import { NOTICES } from "@/lib/tools/notices"
import { formatPercent, percentageFromCgpa, percentageOf, PERCENT_LIMITS, reaches, type CgpaRule } from "@/lib/tools/percentage"

const MAX_ROWS = 12
const KINDS = [
  { value: "marks", label: "Marks" },
  { value: "cgpa", label: "CGPA" },
] as const
type Kind = (typeof KINDS)[number]["value"]

const RULES: { value: string; label: string; rule: CgpaRule | null }[] = [
  { value: "10", label: "CGPA × 10", rule: { multiplyBy: 10 } },
  { value: "9.5", label: "CGPA × 9.5", rule: { multiplyBy: 9.5 } },
  { value: "0.75", label: "(CGPA − 0.75) × 10", rule: { multiplyBy: 10, subtract: 0.75 } },
  { value: "own", label: "Another number", rule: null },
]

interface Row {
  id: number
  got: string
  outOf: string
}

const decimal = (text: string) => text.replace(/[^\d.]/g, "").slice(0, 7)

function MarksRows({ rows, onChange }: { rows: Row[]; onChange: (rows: Row[]) => void }) {
  const edit = (id: number, patch: Partial<Row>) => onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold text-foreground">Marks of every semester or year</legend>
      <ul className="space-y-2">
        {rows.map(({ id, got, outOf }, index) => (
          <li key={id} className="grid grid-cols-[1fr_auto_1fr_2.75rem] items-center gap-1.5">
            <TextInput className="tool-field-tight" inputMode="decimal" aria-label={`Row ${index + 1}, marks you got`} placeholder="Got" value={got} aria-invalid={Number(got) > Number(outOf) && outOf !== "" ? true : undefined} onChange={(event) => edit(id, { got: decimal(event.target.value) })} />
            <span className="text-sm text-muted-foreground">out of</span>
            <TextInput className="tool-field-tight" inputMode="decimal" aria-label={`Row ${index + 1}, maximum marks`} placeholder="Max" value={outOf} onChange={(event) => edit(id, { outOf: decimal(event.target.value) })} />
            <button type="button" className="cj-icon-btn disabled:opacity-35" aria-label={`Remove row ${index + 1}`} disabled={rows.length === 1} onClick={() => onChange(rows.filter((row) => row.id !== id))}>
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {rows.length < MAX_ROWS && (
        <ToolButton look="ghost" className="-ml-5 mt-1" onClick={() => onChange([...rows, { id: Math.max(...rows.map((row) => row.id)) + 1, got: "", outOf: "" }])}>
          <Plus className="h-4 w-4" aria-hidden />
          Add a semester
        </ToolButton>
      )}
    </fieldset>
  )
}

function Result({ percent }: { percent: number }) {
  const today = useToday()
  return (
    <div className="space-y-5">
      <div role="status" className="tool-solid p-6 sm:p-7">
        <p className="font-medium">Percentage to write in the form</p>
        <p className="mt-1 text-5xl font-bold leading-tight tracking-tight tabular-nums sm:text-6xl">{formatPercent(percent)}%</p>
      </div>
      <div className="cj-card p-5 sm:p-6">
        <h3 className="text-lg font-bold text-foreground">Does it reach the limit?</h3>
        <ul className="mt-2 divide-y">
          {PERCENT_LIMITS.map((limit) => (
            <li key={limit} className="flex items-center justify-between gap-3 py-3">
              <span className="font-medium text-foreground">{limit}% or more</span>
              <VerdictLabel verdict={reaches(percent, limit) ? "fits" : "no"}>{reaches(percent, limit) ? "Yes" : "No"}</VerdictLabel>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          We never round up. The IBPS notice says 59.99% is treated as less than 60%. Other notices can have their own rule.
        </p>
        <SourceNote source={NOTICES.ibpsPo} today={today} className="mt-2" />
      </div>
    </div>
  )
}

export default function PercentageCalculatorClient() {
  const [kind, setKind] = useState<Kind>("marks")
  const [rows, setRows] = useState<Row[]>([{ id: 1, got: "", outOf: "" }, { id: 2, got: "", outOf: "" }])
  const [cgpa, setCgpa] = useState("")
  const [ruleId, setRuleId] = useState("")
  const [ownNumber, setOwnNumber] = useState("")

  const filled = rows.filter((row) => row.got !== "" && row.outOf !== "")
  const isWrongRow = filled.some((row) => Number(row.got) > Number(row.outOf))
  const rule = RULES.find((entry) => entry.value === ruleId)?.rule ?? (Number(ownNumber) > 0 ? { multiplyBy: Number(ownNumber) } : null)
  const cgpaPercent = cgpa !== "" && ruleId !== "" && rule ? percentageFromCgpa(Number(cgpa), rule) : null
  const percent = kind === "cgpa" ? cgpaPercent : isWrongRow ? null : percentageOf(filled.map((row) => ({ got: Number(row.got), outOf: Number(row.outOf) })))
  const isImpossible = kind === "cgpa" && cgpa !== "" && ruleId !== "" && rule !== null && cgpaPercent === null

  return (
    <ToolColumns
      inputsLabel="Your result"
      inputs={
        <>
          <ChoiceGroup<Kind> label="What is on your mark sheet?" options={KINDS} value={kind} onChange={setKind} />
          {kind === "marks" ? (
            <MarksRows rows={rows} onChange={setRows} />
          ) : (
            <>
              <Field label="CGPA" error={isImpossible ? "This does not give a percentage from 0 to 100. Check the CGPA and the rule." : undefined}>
                {(props) => <TextInput {...props} inputMode="decimal" value={cgpa} onChange={(event) => setCgpa(decimal(event.target.value))} />}
              </Field>
              <ChoiceGroup label="Rule of your university" options={RULES} value={ruleId} onChange={setRuleId} />
              {ruleId === "own" && (
                <Field label="Multiply the CGPA by">
                  {(props) => <TextInput {...props} inputMode="decimal" value={ownNumber} onChange={(event) => setOwnNumber(decimal(event.target.value))} />}
                </Field>
              )}
              <p className="text-sm leading-relaxed text-muted-foreground">The rule is usually on the back of the mark sheet or on the university website. Recruiters can ask for proof of it.</p>
            </>
          )}
        </>
      }
    >
      {percent !== null ? (
        <Result percent={percent} />
      ) : (
        <EmptyResult title={kind === "marks" ? (isWrongRow ? "Check the marks" : "Add your marks") : "Add your CGPA and the rule"}>
          {kind === "marks" ? (isWrongRow ? "In one row the marks you got are more than the maximum." : "Type the marks you got and the maximum for each semester. All of them are added first, as forms ask.") : "There is no single rule for all universities, so choose the one yours uses."}
        </EmptyResult>
      )}
    </ToolColumns>
  )
}
