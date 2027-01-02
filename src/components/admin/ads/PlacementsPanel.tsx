"use client"

import { useState } from "react"
import { Copy, RotateCcw } from "lucide-react"
import { Button } from "@/components/admin/button"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "@/components/ui/toast"
import { DEVICES, maxWidthOf, PAGE_GROUPS, PAGE_TYPE_IDS, PAGE_TYPES, POSITIONS, type Device, type PageType, type Position } from "@/lib/ads/catalog"
import { completePlacements, defaultPlacements, OFF, type AdUnit, type PagePlacements, type Placement } from "@/lib/ads/settings"
import type { PanelProps } from "./AdsManager"
import { PageMap } from "./PageMap"

/** In the other groups every page has its own positions, so there is nothing to copy. */
const GROUPS_OF_SIMILAR_PAGES = ["Lists", "Detail pages"]

function similarPages(page: PageType): PageType[] {
  const { group } = PAGE_TYPES[page]
  return GROUPS_OF_SIMILAR_PAGES.includes(group) ? PAGE_TYPE_IDS.filter((id) => id !== page && PAGE_TYPES[id].group === group) : []
}

export function PlacementsPanel({ draft, onChange }: PanelProps) {
  const [page, setPage] = useState<PageType>("job")
  const { placements, units } = draft
  const current = placements[page]
  const similar = similarPages(page)

  const setPages = (changes: Partial<Record<PageType, PagePlacements>>) => onChange({ placements: { ...placements, ...changes } })
  const setPlacement = (position: Position, placement: Placement) => setPages({ [page]: { ...current, [position]: placement } })

  const copyToSimilar = () => {
    setPages(Object.fromEntries(similar.map((id) => [id, structuredClone(current)])))
    toast(`Copied to ${similar.length} other pages. Save to apply.`, "default", { label: "Undo", onClick: () => onChange({ placements }) })
  }
  const reset = () => setPages({ [page]: completePlacements({ [page]: defaultPlacements(page) }, units)[page] })

  return (
    <section aria-label="Placements" className="border border-rule bg-background">
      <div className="flex flex-col gap-4 border-b border-rule p-4 sm:p-5 lg:flex-row lg:items-end lg:justify-between">
        <PageSelect value={page} onChange={setPage} />
        <div className="flex flex-wrap gap-2">
          {similar.length > 0 && (
            <Button variant="outline" size="sm" onClick={copyToSimilar}>
              <Copy aria-hidden /> {PAGE_TYPES[page].group === "Lists" ? "Copy to all lists" : "Copy to all detail pages"}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw aria-hidden /> Reset this page
          </Button>
        </div>
      </div>

      <div className="grid gap-6 p-4 sm:p-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <ol className="divide-y divide-rule">
          {PAGE_TYPES[page].positions.map((position, index) => (
            <PositionRow
              key={position}
              number={index + 1}
              position={position}
              placement={current[position]!}
              units={units}
              onChange={(placement) => setPlacement(position, placement)}
            />
          ))}
        </ol>
        <PageMap page={page} placements={current} />
      </div>
    </section>
  )
}

function PageSelect({ value, onChange }: { value: PageType; onChange: (page: PageType) => void }) {
  return (
    <div className="w-full max-w-sm">
      <label htmlFor="ads-page" className="mb-1.5 block text-sm font-semibold text-foreground">
        Page
      </label>
      <Select value={value} onValueChange={(page) => onChange(page as PageType)}>
        <SelectTrigger id="ads-page" className="h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PAGE_GROUPS.map((group) => (
            <SelectGroup key={group}>
              <SelectLabel>{group}</SelectLabel>
              {PAGE_TYPE_IDS.filter((id) => PAGE_TYPES[id].group === group).map((id) => (
                <SelectItem key={id} value={id}>
                  {PAGE_TYPES[id].label}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

interface PositionRowProps {
  number: number
  position: Position
  placement: Placement
  units: AdUnit[]
  onChange: (placement: Placement) => void
}

function PositionRow({ number, position, placement, units, onChange }: PositionRowProps) {
  const { label, hint } = POSITIONS[position]
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center bg-foreground text-xs font-bold tabular-nums text-background" aria-hidden>
          {number}
        </span>
        <div>
          <h3 className="font-semibold leading-6 text-foreground">{label}</h3>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {DEVICES.map((device) => (
          <DeviceChoice
            key={device.id}
            device={device}
            position={position}
            value={placement[device.id]}
            units={units}
            onChange={(id) => onChange({ ...placement, [device.id]: id })}
          />
        ))}
      </div>
    </li>
  )
}

/** Banners that fit, plus native ads, which fit anywhere but can't repeat inside a list. */
function choicesFor(position: Position, device: Device, units: AdUnit[], selected: string): AdUnit[] {
  const maxWidth = maxWidthOf(position, device) ?? 0
  return units.filter((unit) => unit.id === selected || (unit.type === "banner" ? unit.width <= maxWidth : position !== "rows"))
}

interface DeviceChoiceProps {
  device: (typeof DEVICES)[number]
  position: Position
  value: string
  units: AdUnit[]
  onChange: (unitId: string) => void
}

function DeviceChoice({ device, position, value, units, onChange }: DeviceChoiceProps) {
  const available = maxWidthOf(position, device.id) !== null
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs text-muted-foreground" title={device.hint}>
        {device.label}
      </p>
      {available ? (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger className="h-11" aria-label={`${POSITIONS[position].label}, ${device.label}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={OFF}>No ad</SelectItem>
            {choicesFor(position, device.id, units, value).map((unit) => (
              <SelectItem key={unit.id} value={unit.id}>
                {unit.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <p className="flex h-11 items-center border border-dashed border-rule px-3 text-sm text-muted-foreground">No space here</p>
      )}
    </div>
  )
}
