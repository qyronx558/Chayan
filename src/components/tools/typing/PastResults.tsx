"use client"

import { z } from "zod"
import { Disclosure, ToolButton } from "@/components/tools/fields"
import { formatDay } from "@/lib/tools/age"

export const pastSchema = z.array(z.object({ day: z.string(), test: z.string(), wpm: z.number(), accuracy: z.number() }))
export type PastResult = z.infer<typeof pastSchema>[number]

export function PastResults({ past, onClear }: { past: PastResult[]; onClear: () => void }) {
  if (past.length === 0) return null
  const best = Math.max(...past.map((entry) => entry.wpm))
  const average = Math.round(past.reduce((sum, entry) => sum + entry.wpm, 0) / past.length)
  return (
    <div className="cj-card px-5 py-2.5">
      <Disclosure title={`Your last ${past.length === 1 ? "test" : `${past.length} tests`}: best ${best}, average ${average} words a minute`}>
        <table className="w-full text-[0.9375rem]">
          <thead className="sr-only">
            <tr>
              <th>Test</th>
              <th>Speed</th>
              <th>Accuracy</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {past.map((entry, index) => (
              <tr key={index}>
                <th scope="row" className="py-2.5 pr-3 text-left font-normal text-muted-foreground">
                  {formatDay(entry.day)}, {entry.test}
                </th>
                <td className="whitespace-nowrap py-2.5 text-right font-semibold tabular-nums">{entry.wpm} wpm</td>
                <td className="py-2.5 pl-3 text-right tabular-nums text-muted-foreground">{entry.accuracy}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-sm text-muted-foreground">Kept on this device only.</p>
        <ToolButton look="ghost" className="-ml-5" onClick={onClear}>
          Clear results
        </ToolButton>
      </Disclosure>
    </div>
  )
}
