"use client"

import { useState } from "react"
import { Calculator } from "lucide-react"
import { SidePanel } from "@/components/shared/SidePanel"

const toNumber = (value: string) => {
  const n = parseFloat(value)
  return Number.isFinite(n) ? Math.max(0, n) : 0
}

function NumberField({ label, value, onChange, step = 1 }: { label: string; value: string; onChange: (value: string) => void; step?: number }) {
  return (
    <label className="block text-sm font-semibold text-foreground">
      {label}
      <input type="number" min={0} step={step} inputMode="decimal" placeholder="0" value={value} onChange={(e) => onChange(e.target.value)} className="cj-field mt-1.5 tabular-nums" />
    </label>
  )
}

/** Works out a score from right and wrong answers and the paper's marking scheme. */
export function MarksCalculator() {
  const [right, setRight] = useState("")
  const [wrong, setWrong] = useState("")
  const [plus, setPlus] = useState("2")
  const [minus, setMinus] = useState("0.5")
  const touched = right !== "" || wrong !== ""
  const score = toNumber(right) * toNumber(plus) - toNumber(wrong) * toNumber(minus)

  return (
    <SidePanel
      title="Marks calculator"
      trigger={
        <button type="button" className="cj-btn cj-btn-outline !px-4">
          <Calculator className="h-4 w-4" aria-hidden />
          Marks calculator
        </button>
      }
    >
      <p className="mt-1 text-muted-foreground">Count your right and wrong answers from the key.</p>
      <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-4">
        <NumberField label="Right answers" value={right} onChange={setRight} />
        <NumberField label="Wrong answers" value={wrong} onChange={setWrong} />
        <NumberField label="Marks per right" value={plus} onChange={setPlus} step={0.25} />
        <NumberField label="Cut per wrong" value={minus} onChange={setMinus} step={0.25} />
      </div>
      <div className="mt-6 flex items-baseline justify-between rounded-[14px] bg-[var(--cj-surface-2)] px-5 py-4">
        <span className="text-muted-foreground">Your score</span>
        <output className="text-3xl font-bold tabular-nums text-foreground">{touched ? +score.toFixed(2) : "–"}</output>
      </div>
      <p className="cj-small mt-3 text-muted-foreground">Leave out skipped questions. Marking differs by paper, so check the notice.</p>
    </SidePanel>
  )
}
