"use client"

import { useState } from "react"
import { Check, Copy, Hash } from "lucide-react"
import { SidePanel } from "@/components/shared/SidePanel"
import { useDeviceValue } from "@/hooks/useDeviceValue"

export const useRollNumber = () => useDeviceValue("ChayanJobs_roll_no_v1")

/** Keeps the visitor's roll number at hand, so it can be pasted into a result PDF's search. */
export function RollNumber() {
  const [roll, setRoll] = useRollNumber()
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(roll)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard is blocked: the number is still on screen to copy by hand.
    }
  }

  return (
    <SidePanel
      title="My roll number"
      trigger={
        <button type="button" className="cj-btn cj-btn-outline max-w-full !px-4">
          <Hash className="h-4 w-4 shrink-0" aria-hidden />
          <span className="truncate">{roll ? `Roll no. ${roll}` : "Save my roll number"}</span>
        </button>
      }
    >
      <p className="mt-1 text-muted-foreground">Save it once, then paste it into any result PDF.</p>
      <label className="mt-5 block text-sm font-semibold text-foreground">
        Roll number
        <input
          value={roll}
          onChange={(e) => setRoll(e.target.value.replace(/[^\w/-]/g, "").slice(0, 20))}
          placeholder="2401106532"
          autoComplete="off"
          className="cj-field mt-1.5 tabular-nums"
        />
      </label>
      <button type="button" onClick={copy} disabled={!roll} className="cj-btn cj-btn-primary mt-3 w-full disabled:opacity-50">
        {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
        <span role="status">{copied ? "Copied" : "Copy"}</span>
      </button>
      <ol className="mt-6 list-decimal space-y-2 pl-5 marker:text-muted-foreground">
        <li>Open the result PDF.</li>
        <li>Press Ctrl+F, or choose “Find in page” on a phone.</li>
        <li>Paste your roll number.</li>
      </ol>
      <p className="cj-small mt-5 text-muted-foreground">Saved on this device only.</p>
    </SidePanel>
  )
}
