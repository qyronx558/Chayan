"use client"

import type { ReactNode } from "react"
import { CheckRow } from "@/components/jobs/job-ui"
import { SidePanel } from "@/components/shared/SidePanel"
import { useDeviceValue } from "@/hooks/useDeviceValue"

export interface ChecklistItem {
  id: string
  label: string
}

/** Side panel with a checklist the visitor ticks off. `children` is the trigger button. */
export function ChecklistSheet({
  storageKey,
  title,
  items,
  doneText,
  footer,
  children,
}: {
  /** Ticked ids are stored under this key, joined by commas. */
  storageKey: string
  title: string
  items: ChecklistItem[]
  doneText: string
  footer?: ReactNode
  children: ReactNode
}) {
  const [raw, setRaw] = useDeviceValue(storageKey)
  const ticked = new Set(raw ? raw.split(",") : [])
  const done = items.filter((item) => ticked.has(item.id)).length

  const toggle = (id: string) => {
    const next = new Set(ticked)
    if (!next.delete(id)) next.add(id)
    setRaw([...next].join(","))
  }

  return (
    <SidePanel title={title} trigger={children}>
      <p className="mt-1 text-muted-foreground" role="status">
        {done === items.length ? doneText : `${done} of ${items.length} checked`}
      </p>
      <ul className="mt-5 space-y-1">
        {items.map((item) => (
          <li key={item.id}>
            <CheckRow checked={ticked.has(item.id)} onToggle={() => toggle(item.id)}>
              {item.label}
            </CheckRow>
          </li>
        ))}
      </ul>
      <p className="cj-small mt-3 text-muted-foreground">Saved on this device.</p>
      {footer}
    </SidePanel>
  )
}
