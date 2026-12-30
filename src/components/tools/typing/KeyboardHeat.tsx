"use client"

import { useState } from "react"
import { ToolButton } from "@/components/tools/fields"
import { missRate, weakestKeys, type KeyCount } from "@/lib/tools/typing-session"

const ROWS = ["1234567890-=", "qwertyuiop[]", "asdfghjkl;'", "zxcvbnm,./"]
const WITH_SHIFT = "!@#$%^&*()_+{}:\"<>?"
const WITHOUT_SHIFT = "1234567890-=[];',./"

/** Signs typed with Shift belong to the key they are printed on. */
function byKey(counts: KeyCount[]): Map<string, KeyCount> {
  const keys = new Map<string, KeyCount>()
  for (const { key, right, wrong } of counts) {
    const shifted = WITH_SHIFT.indexOf(key)
    const base = shifted < 0 ? key : WITHOUT_SHIFT[shifted]
    const old = keys.get(base) ?? { key: base, right: 0, wrong: 0 }
    keys.set(base, { key: base, right: old.right + right, wrong: old.wrong + wrong })
  }
  return keys
}

const describe = ({ key, right, wrong }: KeyCount) => `${key.toUpperCase()}: missed ${wrong} of ${right + wrong}`

/** The keyboard, darker where more presses were missed. */
export function KeyboardHeat({ counts, onPractise, onClear }: { counts: KeyCount[]; onPractise: () => void; onClear: () => void }) {
  const [active, setActive] = useState<string | null>(null)
  if (counts.length === 0) return null
  const keys = byKey(counts)
  const weakest = weakestKeys([...keys.values()])
  const worst = Math.max(0.01, ...[...keys.values()].map(missRate))
  const shown = active ? keys.get(active) : undefined
  return (
    <section className="cj-card p-5" aria-labelledby="key-map">
      <h3 id="key-map" className="text-lg font-bold text-foreground">
        Keys you miss
      </h3>
      <p className="mt-1 text-[0.9375rem] text-muted-foreground">{weakest.length ? `Across your tests on this device. ${weakest.map(describe).join(", ")}.` : "No key missed so far."}</p>
      <div className="mt-4 space-y-1 sm:space-y-1.5" aria-hidden onPointerLeave={() => setActive(null)}>
        {ROWS.map((row, index) => (
          <div key={row} className="flex gap-1 sm:gap-1.5" style={{ paddingLeft: `${index * 2.5}%` }}>
            {[...row].map((key) => {
              const count = keys.get(key)
              const heat = count ? Math.round((missRate(count) / worst) * 50) : 0
              return (
                <span key={key} onPointerEnter={() => setActive(key)} onPointerDown={() => setActive(key)} className="typing-key" data-unused={!count || undefined} style={{ backgroundColor: `color-mix(in oklch, var(--tint) ${heat}%, var(--cj-surface))` }}>
                  {key}
                </span>
              )
            })}
          </div>
        ))}
      </div>
      <p className="mt-3 min-h-6 text-sm text-muted-foreground" aria-hidden>
        {active ? (shown ? describe(shown) : `${active.toUpperCase()}: not typed yet`) : "Darker keys are missed more often. Point at a key to see its count."}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {weakest.length > 0 && (
          <ToolButton look="outline" onClick={onPractise}>
            Practise these keys
          </ToolButton>
        )}
        <ToolButton look="ghost" onClick={onClear}>
          Clear key record
        </ToolButton>
      </div>
    </section>
  )
}
