"use client"

import { inferSelectionSteps } from "@/lib/job-insights"
import { containsHtml } from "@/lib/blog-prose"
import { RichTextView } from "@/components/shared/RichTextView"
import { JOB_PROSE } from "@/components/private/job-list-utils"

/** Selection stages in the order the notification lists them. */
export function JobSelectionStepper({ selectionProcess }: { selectionProcess: string | null }) {
  if (!selectionProcess) return null
  if (containsHtml(selectionProcess)) {
    return (
      <div className={JOB_PROSE}>
        <RichTextView html={selectionProcess} />
      </div>
    )
  }
  const steps = inferSelectionSteps(selectionProcess)
  if (steps.length <= 1) return <p className="whitespace-pre-line text-foreground">{selectionProcess}</p>
  return (
    <ol>
      {steps.map((step, i) => (
        <li key={i} className="relative flex gap-3.5 pb-5 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden className="absolute bottom-0 left-[13px] top-7 w-px bg-[var(--cj-border-strong)]" />}
          <span aria-hidden className="cj-tile h-7 w-7 !rounded-full text-xs font-semibold tabular-nums">
            {i + 1}
          </span>
          <span className="min-w-0 break-words pt-0.5 text-foreground">{step.label}</span>
        </li>
      ))}
    </ol>
  )
}
