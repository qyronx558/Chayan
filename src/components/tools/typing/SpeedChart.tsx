"use client"

import { useState } from "react"
import { X } from "lucide-react"
import { Disclosure } from "@/components/tools/fields"
import type { TimeSlice } from "@/lib/tools/typing-session"

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`
const span = ({ from, to }: TimeSlice) => `${clock(from)} to ${clock(to)}`

/** A round number at or above the highest speed. */
const topOf = (slices: TimeSlice[]) => Math.max(20, Math.ceil(Math.max(...slices.map((slice) => slice.speed)) / 20) * 20)

/** Speed through the test, with a cross where keys were missed. */
export function SpeedChart({ slices }: { slices: TimeSlice[] }) {
  const [active, setActive] = useState<number | null>(null)
  if (slices.length < 2) return null
  const top = topOf(slices)
  const x = (index: number) => ((index + 0.5) / slices.length) * 100
  const y = (speed: number) => 100 - (speed / top) * 100
  const shown = active === null ? null : slices[active]
  return (
    <section className="cj-card p-5" aria-labelledby="speed-chart">
      <h3 id="speed-chart" className="text-lg font-bold text-foreground">
        Speed through the test
      </h3>
      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-[var(--tool-ink)]" aria-hidden /> Words a minute, right keys only
        </span>
        <span className="inline-flex items-center gap-1">
          <X className="h-4 w-4 text-ap-bad" strokeWidth={3} aria-hidden /> Wrong keys
        </span>
      </p>
      <div className="mt-6 flex gap-2" aria-hidden>
        <div className="relative h-44 w-8 text-right text-xs tabular-nums text-muted-foreground">
          {[0, top / 2, top].map((value) => (
            <span key={value} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(value)}%` }}>
              {value}
            </span>
          ))}
        </div>
        <div className="relative h-44 min-w-0 flex-1" onPointerLeave={() => setActive(null)}>
          {[0, top / 2, top].map((value) => (
            <span key={value} className="absolute inset-x-0 border-t border-rule/50" style={{ top: `${y(value)}%` }} />
          ))}
          {active !== null && <span className="absolute inset-y-0 w-px bg-foreground/40" style={{ left: `${x(active)}%` }} />}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
            <polyline points={slices.map((slice, i) => `${x(i)},${y(slice.speed)}`).join(" ")} fill="none" stroke="var(--tool-ink)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {slices.map((slice, i) => slice.mistakes > 0 && <X key={slice.from} className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 text-ap-bad" strokeWidth={3} style={{ left: `${x(i)}%`, top: `${y(slice.speed)}%` }} />)}
          {active !== null && shown && !shown.mistakes && <span className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--tool-ink)] ring-2 ring-[var(--cj-surface)]" style={{ left: `${x(active)}%`, top: `${y(shown.speed)}%` }} />}
          <div className="absolute inset-0 flex">
            {slices.map((slice, i) => (
              <span key={slice.from} className="h-full flex-1" onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)} />
            ))}
          </div>
          {active !== null && shown && (
            <div className="pointer-events-none absolute -top-5 z-10 w-max rounded-[10px] bg-foreground px-3 py-2 text-xs leading-snug text-background" style={x(active) < 50 ? { left: `calc(${x(active)}% + 10px)` } : { right: `calc(${100 - x(active)}% + 10px)` }}>
              <strong className="block text-sm tabular-nums">{shown.speed} words a minute</strong>
              {shown.mistakes} wrong {shown.mistakes === 1 ? "key" : "keys"}, {span(shown)}
            </div>
          )}
        </div>
      </div>
      <div className="ml-10 mt-2 flex justify-between text-xs tabular-nums text-muted-foreground" aria-hidden>
        <span>0:00</span>
        <span>{clock(slices[slices.length - 1].to)}</span>
      </div>
      <Disclosure title="See this as a table" className="mt-2">
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-2 font-medium">Time</th>
                <th className="py-2 pl-3 text-right font-medium">Words a minute</th>
                <th className="py-2 pl-3 text-right font-medium">Wrong keys</th>
              </tr>
            </thead>
            <tbody className="divide-y tabular-nums">
              {slices.map((slice) => (
                <tr key={slice.from}>
                  <th scope="row" className="py-2 text-left font-normal">
                    {span(slice)}
                  </th>
                  <td className="py-2 text-right">{slice.speed}</td>
                  <td className="py-2 text-right">{slice.mistakes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Disclosure>
    </section>
  )
}
