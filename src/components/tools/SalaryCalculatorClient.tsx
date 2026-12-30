"use client"

import { useState } from "react"
import { CheckRow, Disclosure, Field, SelectInput, Slider, ToolColumns } from "@/components/tools/fields"
import { SourceNote } from "@/components/tools/verdict"
import { useToday } from "@/hooks/useToday"
import { calculatePay, cityClassOf, formatRupees, payLevel, payStep, whatIfBasic, type PayInput, type PayResult } from "@/lib/tools/pay"
import { DA_RATE, DELHI_RATE_CITIES, HRA_RULES, LEVEL_POSTS, PAY_LEVELS, PAY_SOURCES, PENSION_PERCENT, X_CITIES, Y_CITIES, Y_RATE_BY_ORDER } from "@/lib/tools/pay-rules"

const OTHER_PLACE = ""
const MONTHS = 12
/** The factor the 7th Pay Commission used, shown only as a starting point. */
const LAST_FACTOR = 2.57

const START: PayInput = { level: "6", step: 1, city: "Delhi", hasDisability: false, hasGovernmentHouse: false, usesOfficeTransport: false, hasHealthScheme: true }

const LARGE_CITIES = [...X_CITIES, ...DELHI_RATE_CITIES].sort()
const MEDIUM_CITIES = [...Y_CITIES.filter((city) => !DELHI_RATE_CITIES.includes(city)), ...Y_RATE_BY_ORDER].sort()

const cityOptions = (cities: string[]) =>
  cities.map((city) => (
    <option key={city} value={city}>
      {city}
    </option>
  ))

function PayInputs({ input, change }: { input: PayInput; change: (patch: Partial<PayInput>) => void }) {
  const { steps } = payLevel(input.level)
  return (
    <>
      <Field label="Pay level" hint={LEVEL_POSTS[input.level] ? `For example: ${LEVEL_POSTS[input.level]}` : "The notice prints the level of each post."}>
        {(props) => (
          <SelectInput {...props} value={input.level} onChange={(event) => change({ level: event.target.value, step: 1 })}>
            {PAY_LEVELS.map(({ level, entry }) => (
              <option key={level} value={level}>
                Level {level}, starts at {formatRupees(entry)}
              </option>
            ))}
          </SelectInput>
        )}
      </Field>
      <Field label="Basic pay" hint="New staff start at step 1. Each step is about one year.">
        {(props) => (
          <SelectInput {...props} value={input.step} onChange={(event) => change({ step: Number(event.target.value) })}>
            {Array.from({ length: steps }, (_, index) => index + 1).map((step) => (
              <option key={step} value={step}>
                Step {step}: {formatRupees(payStep(input.level, step))}
              </option>
            ))}
          </SelectInput>
        )}
      </Field>
      <Field label="City of posting">
        {(props) => (
          <SelectInput {...props} value={input.city} onChange={(event) => change({ city: event.target.value })}>
            <option value={OTHER_PLACE}>Any other place</option>
            <optgroup label="Largest cities">{cityOptions(LARGE_CITIES)}</optgroup>
            <optgroup label="Medium cities">{cityOptions(MEDIUM_CITIES)}</optgroup>
          </SelectInput>
        )}
      </Field>
      <div>
        <CheckRow label="I get a government house" checked={input.hasGovernmentHouse} onChange={(hasGovernmentHouse) => change({ hasGovernmentHouse })} />
        <CheckRow label="I use office transport" checked={input.usesOfficeTransport} onChange={(usesOfficeTransport) => change({ usesOfficeTransport })} />
        <CheckRow label="CGHS medical cover" hint="Only in cities where CGHS runs" checked={input.hasHealthScheme} onChange={(hasHealthScheme) => change({ hasHealthScheme })} />
        <CheckRow label="Double transport allowance" hint="For staff with certain disabilities" checked={input.hasDisability} onChange={(hasDisability) => change({ hasDisability })} />
      </div>
    </>
  )
}

interface MoneyRow {
  label: string
  amount: number
  /** Chart colour, when the row is also a part of the bar. */
  colour?: string
}

function MoneyTable({ caption, rows, total }: { caption: string; rows: MoneyRow[]; total: MoneyRow }) {
  return (
    <table className="w-full text-[0.9375rem]">
      <caption className="pb-2 text-left text-base font-bold text-foreground">{caption}</caption>
      <tbody className="divide-y">
        {rows.map(({ label, amount, colour }) => (
          <tr key={label}>
            <th scope="row" className="py-3 pr-4 text-left font-normal text-muted-foreground">
              {colour && <span className="mr-2.5 inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: colour }} aria-hidden />}
              {label}
            </th>
            <td className="py-3 text-right font-medium tabular-nums text-foreground">{formatRupees(amount)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t-2">
          <th scope="row" className="pt-3 pr-4 text-left font-bold text-foreground">
            {total.label}
          </th>
          <td className="pt-3 text-right font-bold tabular-nums text-foreground">{formatRupees(total.amount)}</td>
        </tr>
      </tfoot>
    </table>
  )
}

/** What the gross pay is made of. The table under it is its legend and holds every value. */
function PayBar({ rows, gross }: { rows: MoneyRow[]; gross: number }) {
  return (
    <div className="flex h-5 gap-0.5" aria-hidden>
      {rows.filter((row) => row.amount > 0).map(({ label, amount, colour }) => (
        <span key={label} title={`${label}: ${formatRupees(amount)}, ${Math.round((amount / gross) * 100)}% of gross pay`} className="min-w-1 first:rounded-l-[4px] last:rounded-r-[4px] hover:opacity-80" style={{ flexGrow: amount, flexBasis: 0, background: colour }} />
      ))}
    </div>
  )
}

function Breakdown({ pay, city }: { pay: PayResult; city: string }) {
  const paid: MoneyRow[] = [
    { label: "Basic pay", amount: pay.basic, colour: "var(--data-1)" },
    { label: `Dearness allowance (${DA_RATE.percent}%)`, amount: pay.da, colour: "var(--data-2)" },
    { label: `House rent allowance${pay.hra ? ` (${HRA_RULES[cityClassOf(city)].percent}%)` : ""}`, amount: pay.hra, colour: "var(--data-3)" },
    { label: "Transport allowance with DA", amount: pay.transport, colour: "var(--data-4)" },
  ]
  const cuts: MoneyRow[] = [
    { label: `Pension, NPS or UPS (${PENSION_PERCENT}%)`, amount: pay.pension },
    { label: "Income tax, monthly share", amount: pay.tax },
    { label: "CGHS", amount: pay.health },
    { label: "Group insurance (CGEGIS)", amount: pay.insurance },
  ]
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      <div className="cj-card space-y-5 p-5 sm:p-6">
        <PayBar rows={paid} gross={pay.gross} />
        <MoneyTable caption="What you are paid" rows={paid} total={{ label: "Gross pay", amount: pay.gross }} />
      </div>
      <div className="cj-card p-5 sm:p-6">
        <MoneyTable caption="What is cut" rows={cuts} total={{ label: "Total cut", amount: pay.deductions }} />
      </div>
    </div>
  )
}

function PayHeadline({ pay }: { pay: PayResult }) {
  const facts = [
    { label: "Before cuts", amount: pay.gross },
    { label: "Cut each month", amount: pay.deductions },
    { label: "In hand a year", amount: pay.inHand * MONTHS },
  ]
  return (
    <div className="tool-solid p-6 sm:p-7">
      <div role="status">
        <p className="font-medium">Estimated in-hand pay each month</p>
        <p className="mt-1 text-5xl font-bold leading-tight tracking-tight tabular-nums sm:text-6xl">{formatRupees(pay.inHand)}</p>
      </div>
      <dl className="mt-5 grid gap-2 border-t border-white/30 pt-4 sm:grid-cols-3 sm:gap-6">
        {facts.map(({ label, amount }) => (
          <div key={label} className="flex items-baseline justify-between gap-3 sm:block">
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="text-lg font-bold tabular-nums">{formatRupees(amount)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function NextCommission({ basic, today }: { basic: number; today: string }) {
  const [factor, setFactor] = useState(LAST_FACTOR)
  return (
    <Disclosure title="What if the 8th Pay Commission changes the basic pay?" className="cj-card px-5 py-2.5">
      <div className="max-w-xl space-y-4 pb-2">
        <p className="leading-relaxed text-muted-foreground">
          This is not a forecast. The commission has not reported and no factor is approved. Move the slider to see what any factor would do to your basic pay. The last commission used {LAST_FACTOR}.
        </p>
        <Slider label="Factor" valueText={factor.toFixed(2)} min={1.5} max={4} step={0.01} value={factor} onChange={(event) => setFactor(Number(event.target.value))} />
        <p className="text-foreground">
          Basic pay of {formatRupees(basic)} × {factor.toFixed(2)} = <strong className="tabular-nums">{formatRupees(whatIfBasic(basic, factor))}</strong>
        </p>
        <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">DA is normally merged into the new basic pay and starts again from zero, so the real rise is much smaller than the factor suggests.</p>
        <SourceNote source={PAY_SOURCES.eighthCommission} today={today} />
      </div>
    </Disclosure>
  )
}

function Sources({ today }: { today: string }) {
  const sources = Object.values(PAY_SOURCES).filter((source) => source !== PAY_SOURCES.eighthCommission)
  return (
    <Disclosure title="Where these rates come from" className="cj-card px-5 py-2.5">
      <ul className="space-y-2 pb-2">
        {sources.map((source) => (
          <li key={source.label}>
            <SourceNote source={source} today={today} />
          </li>
        ))}
      </ul>
    </Disclosure>
  )
}

export default function SalaryCalculatorClient() {
  const today = useToday()
  const [input, setInput] = useState(START)
  const pay = calculatePay(input)

  return (
    <ToolColumns inputsLabel="Your post" inputs={<PayInputs input={input} change={(patch) => setInput((current) => ({ ...current, ...patch }))} />}>
      <div className="space-y-5">
        <PayHeadline pay={pay} />
        <Breakdown pay={pay} city={input.city} />
        <p className="px-1 text-sm leading-relaxed text-muted-foreground">
          Not counted: bonus, children&apos;s education allowance, risk, uniform, night duty and hard-area allowances, loans, and your own savings. Tax is for 2026-27 under the new regime, on salary alone. State governments, banks and public companies have their own pay rules.
        </p>
        <div className="space-y-3">
          <NextCommission basic={pay.basic} today={today} />
          <Sources today={today} />
        </div>
      </div>
    </ToolColumns>
  )
}
