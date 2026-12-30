"use client"

import { useId, type ComponentProps, type ReactNode } from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

const LABEL = "block text-sm font-semibold text-foreground"

/** A label, its control and one line of help. The control gets the ids it needs. */
export function Field({ label, hint, error, className, children }: { label: string; hint?: string; error?: string; className?: string; children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode }) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className={className}>
      <label htmlFor={id} className={cn(LABEL, "mb-1.5")}>
        {label}
      </label>
      {children({ id, "aria-describedby": note ? `${id}-note` : undefined, "aria-invalid": error ? true : undefined })}
      {note && (
        <p id={`${id}-note`} className={cn("mt-1.5 text-[0.8125rem] leading-snug", error ? "font-medium text-brick" : "text-muted-foreground")}>
          {note}
        </p>
      )}
    </div>
  )
}

/** The phone's own picker: quick to use and works with every screen reader. */
export function SelectInput({ className, ...props }: ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select className={cn("tool-field", className)} {...props} />
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </span>
  )
}

export function TextInput({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn("tool-field", className)} {...props} />
}

export function DateInput(props: ComponentProps<"input">) {
  return <TextInput type="date" min="1900-01-01" max="2100-12-31" {...props} />
}

interface Choice<T extends string> {
  value: T
  label: string
  detail?: string
}

/** One choice out of a few, all in view. With details it shows cards, otherwise chips. */
export function ChoiceGroup<T extends string>({ label, options, value, isDisabled, onChange }: { label: string; options: readonly Choice<T>[]; value: T | undefined; isDisabled?: boolean; onChange: (value: T) => void }) {
  const name = useId()
  const hasDetails = options.some((option) => option.detail)
  return (
    <fieldset className="min-w-0" disabled={isDisabled}>
      <legend className={cn(LABEL, "mb-2")}>{label}</legend>
      <div className={hasDetails ? "grid gap-2" : "flex flex-wrap gap-2"}>
        {options.map((option) => (
          <label key={option.value} className={hasDetails ? "tool-option" : "tool-chip"}>
            <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} className="sr-only" />
            <span className={hasDetails ? "block text-[0.9375rem] font-semibold text-foreground" : undefined}>{option.label}</span>
            {option.detail && <span className="mt-0.5 block text-[0.8125rem] tabular-nums text-muted-foreground">{option.detail}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** An on or off choice that takes effect at once. */
export function CheckRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-2">
      <span className="min-w-0">
        <span className="block text-[0.9375rem] font-medium leading-snug text-foreground">{label}</span>
        {hint && <span className="mt-0.5 block text-[0.8125rem] leading-snug text-muted-foreground">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="tool-switch" />
    </label>
  )
}

export function Slider({ label, valueText, ...props }: ComponentProps<"input"> & { label: string; valueText: string }) {
  return (
    <label className="block">
      <span className="flex justify-between gap-3 text-sm font-semibold text-foreground">
        {label}
        <span className="font-medium tabular-nums text-muted-foreground">{valueText}</span>
      </span>
      <input type="range" aria-valuetext={valueText} className="tool-range" {...props} />
    </label>
  )
}

export function ToolButton({ look = "primary", className, ...props }: ComponentProps<"button"> & { look?: "primary" | "outline" | "ghost" }) {
  const looks = { primary: "tool-btn", outline: "cj-btn-outline", ghost: "tool-ghost" }
  return <button type="button" className={cn("cj-btn", looks[look], className)} {...props} />
}

/** Inputs in a card beside the answer, above it on a phone. The card stays in view when the window is tall enough for all of it. */
export function ToolColumns({ inputs, inputsLabel, children }: { inputs: ReactNode; inputsLabel: string; children: ReactNode }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-7">
      <section aria-label={inputsLabel} className="cj-card min-w-0 space-y-5 p-5 lg:[@media(min-height:58rem)]:sticky lg:[@media(min-height:58rem)]:top-24">
        <h2 className="text-lg font-bold text-foreground">{inputsLabel}</h2>
        {inputs}
      </section>
      <section aria-label="Result" className="min-w-0">
        {children}
      </section>
    </div>
  )
}

export function EmptyResult({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="tool-soft px-5 py-8 sm:px-6">
      <p className="text-xl font-bold text-foreground">{title}</p>
      <p className="mt-1.5 max-w-xl leading-relaxed text-muted-foreground">{children}</p>
    </div>
  )
}

/** Extra content behind its title. */
export function Disclosure({ title, className, children }: { title: ReactNode; className?: string; children: ReactNode }) {
  return (
    <details className={cn("group", className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-[10px] font-semibold text-foreground [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">{title}</span>
        <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      {children}
    </details>
  )
}
