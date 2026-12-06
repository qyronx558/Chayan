"use client"

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { DATA_INK, n } from "./shared"

/**
 * Daily series as 2px lines on a recessive grid. Colour follows the series key
 * (search, ai, social, direct) from the validated data inks, never its rank, so a
 * series keeps its colour when others are hidden. With 2+ series the legend doubles
 * as direct labels (name + period total); hover shows a crosshair and a ledger tooltip.
 */

export interface SeriesDef {
  key: string
  label: string
  /** Overrides the key's data ink (single-series charts use ink). */
  color?: string
}

const fmtDay = (d: string) => {
  const t = new Date(`${String(d).slice(0, 10)}T00:00:00`)
  return Number.isNaN(t.getTime()) ? String(d) : t.toLocaleDateString("en-IN", { day: "numeric", month: "short" })
}

interface TipEntry {
  dataKey?: string | number
  name?: string | number
  value?: number | string
  color?: string
}

function LedgerTooltip({ active, payload, label }: { active?: boolean; payload?: TipEntry[]; label?: string | number }) {
  if (!active || !payload?.length) return null
  return (
    <div className="min-w-[10rem] border border-foreground bg-background px-3 py-2 shadow-[3px_3px_0_0_var(--color-rule)]">
      <p className="mb-1 border-b border-rule pb-1 font-mono text-[13px] font-semibold text-foreground">{fmtDay(String(label))}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center justify-between gap-4 py-0.5 font-mono text-[13.5px]">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span aria-hidden className="h-[2px] w-3" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="font-semibold tabular-nums text-foreground">{n(Number(p.value))}</span>
        </p>
      ))}
    </div>
  )
}

export function TrafficChart({ data, series, height = 240 }: { data: Record<string, unknown>[]; series: SeriesDef[]; height?: number }) {
  if (!data.length) return null
  const color = (s: SeriesDef) => s.color ?? DATA_INK[s.key] ?? "var(--color-ink)"
  const totals = Object.fromEntries(series.map((s) => [s.key, data.reduce((t, r) => t + (Number(r[s.key]) || 0), 0)]))
  return (
    <figure className="w-full">
      {series.length > 1 && (
        <figcaption className="mb-3 flex flex-wrap gap-x-5 gap-y-1">
          {series.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5 font-mono text-[13.5px]">
              <span aria-hidden className="h-[3px] w-4" style={{ background: color(s) }} />
              <span className="text-foreground">{s.label}</span>
              <span className="tabular-nums text-muted-foreground">{n(totals[s.key])}</span>
            </span>
          ))}
        </figcaption>
      )}
      <div style={{ height }} className="w-full text-muted-foreground">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid stroke="currentColor" strokeOpacity={0.14} vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: "currentColor", fontFamily: "var(--font-outlier)" }}
              tickLine={false}
              axisLine={{ stroke: "var(--color-rule)" }}
              minTickGap={28}
              tickFormatter={(d: string) => fmtDay(d)}
            />
            <YAxis tick={{ fontSize: 11, fill: "currentColor", fontFamily: "var(--font-outlier)" }} tickLine={false} axisLine={false} allowDecimals={false} width={44} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v))} />
            <Tooltip content={({ active, payload, label }) => <LedgerTooltip active={active} payload={payload as unknown as TipEntry[]} label={label as string | number | undefined} />} cursor={{ stroke: "var(--color-ink)", strokeOpacity: 0.35, strokeDasharray: "3 3" }} />
            {series.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={color(s)} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--color-paper)" }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}
