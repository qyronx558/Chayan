"use client"

import { useState, type FormEvent } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/admin/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { parseAdCode } from "@/lib/ads/parse-code"
import { completePlacements, type AdsSettings, type AdUnit } from "@/lib/ads/settings"
import type { PanelProps } from "./AdsManager"

const MAX_NAME_LENGTH = 60

function countUses({ placements }: AdsSettings, unitId: string): number {
  const choices = Object.values(placements).flatMap((page) => Object.values(page).flatMap((placement) => Object.values(placement)))
  return choices.filter((id) => id === unitId).length
}

export function UnitsPanel({ draft, onChange }: PanelProps) {
  const { units, placements } = draft

  const rename = (id: string, name: string) => onChange({ units: units.map((unit) => (unit.id === id ? { ...unit, name } : unit)) })

  const remove = (unit: AdUnit) => {
    const remaining = units.filter(({ id }) => id !== unit.id)
    onChange({ units: remaining, placements: completePlacements(placements, remaining) })
    toast(`"${unit.name}" removed. Its positions now show no ad.`, "default", { label: "Undo", onClick: () => onChange({ units, placements }) })
  }

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <section aria-labelledby="your-ads" className="border border-rule bg-background">
        <h2 id="your-ads" className="border-b border-rule p-4 font-display text-lg font-bold text-foreground sm:px-5">
          Your ads
        </h2>
        {units.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">No ads yet. Paste a code from Adsterra to add your first one.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {units.map((unit) => (
              <UnitRow key={unit.id} unit={unit} uses={countUses(draft, unit.id)} onRename={(name) => rename(unit.id, name)} onRemove={() => remove(unit)} />
            ))}
          </ul>
        )}
      </section>
      <AddUnitForm existing={units} onAdd={(unit) => onChange({ units: [...units, unit] })} />
    </div>
  )
}

interface UnitRowProps {
  unit: AdUnit
  uses: number
  onRename: (name: string) => void
  onRemove: () => void
}

function UnitRow({ unit, uses, onRename, onRemove }: UnitRowProps) {
  const size = unit.type === "banner" ? `Banner, ${unit.width}x${unit.height}` : "Native banner"
  return (
    <li className="flex items-center gap-3 p-4 sm:px-5">
      <div className="min-w-0 flex-1">
        <Input value={unit.name} maxLength={MAX_NAME_LENGTH} onChange={(event) => onRename(event.target.value)} aria-label={`Name of ${size}`} aria-invalid={!unit.name.trim()} />
        <p className="mt-1.5 text-sm text-muted-foreground">
          {size} · {uses === 0 ? "Not used" : `Used in ${uses} ${uses === 1 ? "place" : "places"}`}
        </p>
      </div>
      <Button variant="ghost" size="icon" onClick={onRemove} aria-label={`Remove ${unit.name}`}>
        <Trash2 aria-hidden />
      </Button>
    </li>
  )
}

function AddUnitForm({ existing, onAdd }: { existing: AdUnit[]; onAdd: (unit: AdUnit) => void }) {
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState("")

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const result = parseAdCode(code)
    if (!result.ok) return setError(result.error)
    const duplicate = existing.find((unit) => unit.key === result.unit.key)
    if (duplicate) return setError(`You already have this ad. It's called "${duplicate.name}".`)

    const { unit } = result
    const defaultName = unit.type === "banner" ? `Banner ${unit.width}x${unit.height}` : "Native banner"
    onAdd({ ...unit, id: unit.key, name: name.trim() || defaultName })
    toast("Ad added. Choose where it shows under Placements, then save.", "success")
    setName("")
    setCode("")
    setError("")
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 border border-rule bg-background p-4 sm:p-5">
      <div>
        <h2 className="font-display text-lg font-bold text-foreground">Add an ad</h2>
        <p className="mt-1 text-sm text-muted-foreground">In Adsterra, create a Banner or Native Banner, choose Get code, and paste it here.</p>
      </div>
      <div>
        <label htmlFor="ad-code" className="mb-1.5 block text-sm font-semibold text-foreground">
          Adsterra code
        </label>
        <Textarea
          id="ad-code"
          rows={7}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "ad-code-error" : undefined}
          className="font-mono text-xs"
        />
        {error && (
          <p id="ad-code-error" role="alert" className="mt-1.5 text-sm text-brick">
            {error}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="ad-name" className="mb-1.5 block text-sm font-semibold text-foreground">
          Name (optional)
        </label>
        <Input id="ad-name" value={name} maxLength={MAX_NAME_LENGTH} placeholder="Vertical 160x600" onChange={(event) => setName(event.target.value)} />
      </div>
      <Button type="submit" variant="secondary" disabled={!code.trim()}>
        <Plus aria-hidden /> Add ad
      </Button>
    </form>
  )
}
