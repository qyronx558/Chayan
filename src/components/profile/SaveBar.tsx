"use client"

import { cn } from "@/lib/utils"
import { Spinner } from "@/components/account/ui"

/** Stays in view while there are unsaved edits, whichever section is open. */
export function SaveBar({ saving, problem, onDiscard, onSave }: { saving: boolean; problem?: string; onDiscard: () => void; onSave: () => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-5">
      <div
        role="region"
        aria-label="Unsaved changes"
        className="pointer-events-auto mx-auto flex max-w-xl flex-wrap items-center gap-x-4 gap-y-2 rounded-[20px] border bg-[var(--cj-surface)] p-3 pl-5 shadow-[0_16px_40px_-12px_rgb(0_0_0/.35)]"
      >
        <p role="status" className={cn("min-w-0 flex-1 basis-28 text-sm font-medium", problem ? "text-brick" : "text-foreground")}>
          {problem ?? "Unsaved changes"}
        </p>
        <div className="flex gap-2">
          <button type="button" className="cj-btn cj-btn-outline" disabled={saving} onClick={onDiscard}>
            Discard
          </button>
          <button type="button" className="cj-btn cj-btn-primary disabled:opacity-50" disabled={saving || !!problem} onClick={onSave}>
            {saving && <Spinner />}
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
