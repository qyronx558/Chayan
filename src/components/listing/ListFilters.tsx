"use client"

import { useEffect, useId, useState, type ReactNode } from "react"
import { Check, ChevronDown, MapPin, Search, SlidersHorizontal, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import type { ActiveFilterChip, FilterControl, FilterOption, QuickFilter } from "@/components/listing/types"

type SelectControl = Extract<FilterControl, { kind: "select" }>
type PickerControl = Extract<FilterControl, { kind: "searchable" }>

const MAX_PICKER_OPTIONS = 60

/** Pressing "/" anywhere outside a field jumps to the list search. */
function useSearchShortcut() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
      const input = document.querySelector<HTMLInputElement>("input[data-listing-search]")
      if (!input) return
      event.preventDefault()
      input.focus()
      input.select()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])
}

function SearchField({
  icon: Icon,
  label,
  placeholder,
  value,
  onChange,
  primary,
  suggestions,
}: {
  icon: typeof Search
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  primary?: boolean
  suggestions?: string[]
}) {
  const listId = useId()
  return (
    <div className="flex h-12 min-w-0 items-center gap-2.5 pl-4 pr-1 md:pl-5 md:pr-1.5">
      <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      <input
        data-listing-search={primary || undefined}
        type="text"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        list={suggestions?.length ? listId : undefined}
        onChange={(event) => onChange(event.target.value)}
        className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
      />
      {suggestions?.length ? (
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      ) : null}
      {value ? (
        <button type="button" onClick={() => onChange("")} className="cj-icon-btn" aria-label={`Clear ${label.toLowerCase()}`}>
          <X className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
    </div>
  )
}

/** Free-text "where" field of the search bar. */
export function LocationField({ value, onChange, suggestions }: { value: string; onChange: (value: string) => void; suggestions: string[] }) {
  return <SearchField icon={MapPin} label="Location" placeholder="City or state" value={value} onChange={onChange} suggestions={suggestions} />
}

/** "Where" field that picks from a fixed list, such as the states of India. */
export function LocationSelect({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return (
    <div className="relative flex h-12 min-w-0 items-center">
      <MapPin className="pointer-events-none absolute left-4 h-5 w-5 text-muted-foreground md:left-5" aria-hidden />
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-full w-full min-w-0 cursor-pointer appearance-none truncate rounded-full bg-transparent pl-[2.875rem] pr-10 text-base outline-none md:pl-[3.125rem] [&_option]:bg-background [&_option]:text-foreground",
          value ? "text-foreground" : "text-muted-foreground"
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-4 h-4 w-4 text-muted-foreground" aria-hidden />
    </div>
  )
}

/** Main search of a list; the list updates as you type. `children` is an optional second field, such as "where". */
export function ListSearchBar({
  label = "Search jobs",
  search,
  onSearchChange,
  placeholder,
  children,
}: {
  label?: string
  search: string
  onSearchChange: (value: string) => void
  placeholder: string
  children?: ReactNode
}) {
  useSearchShortcut()
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        // Puts the phone keyboard away so the results are visible.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      }}
      className={cn(
        "cj-card grid transition-colors focus-within:!border-foreground",
        children ? "!rounded-[24px] md:grid-cols-[minmax(0,1.5fr)_1px_minmax(0,1fr)] md:items-center md:!rounded-full" : "!rounded-full"
      )}
    >
      <SearchField primary icon={Search} label={label} placeholder={placeholder} value={search} onChange={onSearchChange} />
      {children && <span aria-hidden className="h-px bg-[var(--cj-border-strong)] md:h-7" />}
      {children}
    </form>
  )
}

/** Pill select. `compact` uses the control's name as the empty option, for the one-line bar. */
export function PillSelect({ control, compact }: { control: SelectControl; compact?: boolean }) {
  return (
    <span className={cn("relative inline-flex", !compact && "w-full")}>
      <select
        id={compact ? undefined : `filter-${control.id}`}
        aria-label={compact ? control.label : undefined}
        data-active={Boolean(compact && control.value && control.id !== "sort")}
        value={control.value}
        onChange={(event) => control.onChange(event.target.value)}
        className={cn("cj-select", compact ? "max-w-56" : "w-full")}
      >
        {control.options.map((o) => (
          <option key={o.value} value={o.value}>
            {compact && !o.value ? control.label : o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </span>
  )
}

/** Long option list: opens in place (no popover inside the sheet) with its own search. */
function Picker({ control }: { control: PickerControl }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const panelId = useId()
  const selected = control.options.find((o) => o.id === control.value)
  const needle = query.trim().toLowerCase()
  const matches = needle ? control.options.filter((o) => o.name.toLowerCase().includes(needle)) : control.options

  const pick = (id: string) => {
    control.onChange(id)
    setOpen(false)
    setQuery("")
  }
  const item = (o: FilterOption) => (
    <li key={o.id}>
      <button
        type="button"
        aria-pressed={control.value === o.id}
        onClick={() => pick(o.id)}
        className="cj-row flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-foreground"
      >
        <span className="min-w-0 break-words">{o.name}</span>
        {control.value === o.id && <Check className="h-4 w-4 shrink-0" aria-hidden />}
      </button>
    </li>
  )

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${control.label}: ${selected?.name ?? control.allLabel}`}
        disabled={control.disabled}
        onClick={() => setOpen((v) => !v)}
        className="cj-field flex items-center justify-between gap-2 !text-sm disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className={cn("truncate", selected && "font-semibold")}>{selected?.name ?? control.allLabel}</span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && !control.disabled && (
        <div id={panelId} className="cj-card mt-2 p-2">
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={control.searchPlaceholder}
            aria-label={control.searchPlaceholder ?? `Search ${control.label.toLowerCase()}`}
            className="cj-field"
          />
          <ul className="mt-2 max-h-60 overflow-y-auto overscroll-contain">
            {!needle && item({ id: "", name: control.allLabel })}
            {matches.slice(0, MAX_PICKER_OPTIONS).map(item)}
            {matches.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">Nothing matches “{query.trim()}”.</li>}
            {matches.length > MAX_PICKER_OPTIONS && (
              <li className="px-3 py-2 text-sm text-muted-foreground">Type to narrow down {matches.length.toLocaleString("en-IN")} options.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  )
}

function SheetControl({ control }: { control: FilterControl }) {
  const id = `filter-${control.id}`
  if (control.kind === "searchable") {
    return (
      <div>
        <span className="mb-1.5 block text-sm font-semibold text-foreground">{control.label}</span>
        <Picker control={control} />
      </div>
    )
  }
  if (control.kind === "dateRange") {
    return (
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-foreground">{control.label}</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="cj-small min-w-0 text-muted-foreground">
            From
            <input type="date" value={control.from} max={control.to || undefined} onChange={(event) => control.onChange(event.target.value, control.to)} className="cj-field mt-1 !px-3 !text-sm" />
          </label>
          <label className="cj-small min-w-0 text-muted-foreground">
            To
            <input type="date" value={control.to} min={control.from || undefined} onChange={(event) => control.onChange(control.from, event.target.value)} className="cj-field mt-1 !px-3 !text-sm" />
          </label>
        </div>
      </fieldset>
    )
  }
  // On/off filters are shown as chips at the top of the panel.
  if (control.kind === "toggle") return null
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-foreground">
        {control.label}
      </label>
      {control.kind === "select" ? (
        <PillSelect control={control} />
      ) : (
        <input
          id={id}
          type={control.kind}
          min={control.kind === "number" ? control.min : undefined}
          inputMode={control.kind === "number" ? "numeric" : undefined}
          placeholder={control.placeholder}
          value={control.value}
          onChange={(event) => control.onChange(event.target.value)}
          className="cj-field"
        />
      )}
    </div>
  )
}

function ToggleChip({ toggle }: { toggle: QuickFilter }) {
  return (
    <button type="button" aria-pressed={toggle.active} onClick={toggle.onToggle} className="cj-chip !h-11 shrink-0 !px-4 !text-sm">
      {toggle.active && <Check className="h-4 w-4" aria-hidden />}
      {toggle.label}
    </button>
  )
}

/** Controls in the bar are native selects, which open the phone's own picker. */
function asSelect(control: FilterControl | undefined): SelectControl | null {
  if (control?.kind === "select") return control
  if (control?.kind !== "searchable" || control.disabled) return null
  return {
    kind: "select",
    id: control.id,
    label: control.label,
    value: control.value,
    onChange: control.onChange,
    options: [{ value: "", label: control.allLabel }, ...control.options.map((o) => ({ value: o.id, label: o.name }))],
  }
}

interface ListFilterBarProps {
  controls: FilterControl[]
  /** Controls also shown directly in the bar, in this order. */
  barIds: string[]
  /** On/off filters; the first `barToggles` of them (one by default) are also shown in the bar. */
  toggles: QuickFilter[]
  barToggles?: number
  popular?: { title: string; items: QuickFilter[] }
  activeCount: number
  total: number
  noun?: { one: string; many: string }
  onClear: () => void
}

/** One line of common filters, plus a panel holding every filter. */
export function ListFilterBar({ controls, barIds, toggles, barToggles = 1, popular, activeCount, total, noun = { one: "job", many: "jobs" }, onClear }: ListFilterBarProps) {
  const barControls = barIds.map((id) => asSelect(controls.find((c) => c.id === id))).filter((c): c is SelectControl => c !== null)

  return (
    <div className="cj-scroll -mx-4 flex items-center gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
      <Sheet>
        <SheetTrigger asChild>
          <button type="button" className="cj-btn cj-btn-outline shrink-0 !px-4">
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
            All filters
            {activeCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1.5 text-xs tabular-nums text-background">
                {activeCount}
                <span className="sr-only"> active</span>
              </span>
            )}
          </button>
        </SheetTrigger>
        <SheetContent
          side="right"
          aria-describedby={undefined}
          className="cj-home cj-soft flex w-full flex-col gap-0 border-[var(--cj-border)] p-0 sm:max-w-md"
        >
          <SheetTitle className="cj-h2 border-b border-[var(--cj-border)] py-4 pl-6 pr-14">Filters</SheetTitle>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-6 py-5">
            <div className="flex flex-wrap gap-2">
              {toggles.map((t) => (
                <ToggleChip key={t.id} toggle={t} />
              ))}
            </div>
            {controls.map((control) => (
              <SheetControl key={control.id} control={control} />
            ))}
            {popular && popular.items.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold text-foreground">{popular.title}</p>
                <div className="flex flex-wrap gap-2">
                  {popular.items.map((s) => (
                    <ToggleChip key={s.id} toggle={s} />
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="flex gap-3 border-t border-[var(--cj-border)] px-6 pb-[max(env(safe-area-inset-bottom),1rem)] pt-4">
            <button type="button" onClick={onClear} disabled={activeCount === 0} className="cj-btn cj-btn-outline disabled:opacity-50">
              Clear all
            </button>
            <SheetClose asChild>
              <button type="button" className="cj-btn cj-btn-primary flex-1">
                {total === 0 ? `No ${noun.many} match` : `Show ${total.toLocaleString("en-IN")} ${total === 1 ? noun.one : noun.many}`}
              </button>
            </SheetClose>
          </div>
        </SheetContent>
      </Sheet>
      {toggles.slice(0, barToggles).map((t) => (
        <ToggleChip key={t.id} toggle={t} />
      ))}
      {barControls.map((control) => (
        <span key={control.id} className="shrink-0">
          <PillSelect control={control} compact />
        </span>
      ))}
    </div>
  )
}

/** What is filtering the list right now, each removable on its own. */
export function ActiveFilters({ filters, onClearAll }: { filters: ActiveFilterChip[]; onClearAll: () => void }) {
  if (filters.length === 0) return null
  return (
    <ul className="mt-3 flex flex-wrap items-center gap-2" aria-label="Active filters">
      {filters.map((f) => (
        <li key={f.id} className="max-w-full">
          <button type="button" onClick={f.onRemove} className="cj-chip max-w-full !bg-[var(--cj-surface-2)]" aria-label={`Remove filter: ${f.label}`}>
            <span className="truncate">{f.label}</span>
            <X className="h-3.5 w-3.5 shrink-0" aria-hidden />
          </button>
        </li>
      ))}
      <li>
        <button type="button" onClick={onClearAll} className="cj-link min-h-9 px-2">
          Clear all
        </button>
      </li>
    </ul>
  )
}
