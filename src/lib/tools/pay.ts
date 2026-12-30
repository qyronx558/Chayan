import {
  DA_RATE, DELHI_RATE_CITIES, HEALTH_RULES, HIGH_TRANSPORT_CITIES, HRA_RULES, INSURANCE_RULES, LOW_LEVEL_MIDDLE_RATE_FROM, PAY_LEVELS, PENSION_PERCENT, TAX_RULES,
  TRANSPORT_RULES, X_CITIES, Y_CITIES, Y_RATE_BY_ORDER,
  type CityClass, type PayLevel,
} from "@/lib/tools/pay-rules"

export interface PayInput {
  level: string
  /** 1 for the entry pay of the level. */
  step: number
  /** A city from the official lists; anything else is paid as a smaller place. */
  city: string
  hasDisability: boolean
  hasGovernmentHouse: boolean
  usesOfficeTransport: boolean
  hasHealthScheme: boolean
}

export interface PayResult {
  basic: number
  da: number
  hra: number
  transport: number
  gross: number
  pension: number
  health: number
  insurance: number
  /** Monthly share of the year's income tax. */
  tax: number
  deductions: number
  inHand: number
}

const MONTHS = 12
const DOUBLE_TRANSPORT_MINIMUM = 2250
const percentOf = (amount: number, percent: number) => Math.round((amount * percent) / 100)

export function payLevel(level: string): PayLevel {
  const found = PAY_LEVELS.find((entry) => entry.level === level)
  if (!found) throw new Error(`Unknown pay level: ${level}`)
  return found
}

/** Each step is the one before plus 3%, rounded to the nearest hundred, as in the official matrix. */
export function payStep(level: string, step: number): number {
  const { entry, steps } = payLevel(level)
  let pay = entry
  for (let current = 1; current < Math.min(step, steps); current++) pay = Math.round((pay * 1.03) / 100) * 100
  return pay
}

export function cityClassOf(city: string): CityClass {
  if (X_CITIES.includes(city) || DELHI_RATE_CITIES.includes(city)) return "X"
  return Y_CITIES.includes(city) || Y_RATE_BY_ORDER.includes(city) ? "Y" : "Z"
}

const levelNumber = (level: string) => parseInt(level, 10)

function transportBase(input: PayInput, basic: number): number {
  const level = levelNumber(input.level)
  const isLowRate = level <= 2 && basic < LOW_LEVEL_MIDDLE_RATE_FROM
  const rates = level >= 9 ? TRANSPORT_RULES.top : isLowRate ? TRANSPORT_RULES.low : TRANSPORT_RULES.middle
  const base = HIGH_TRANSPORT_CITIES.includes(input.city) ? rates.high : rates.other
  return input.hasDisability ? Math.max(base * 2, DOUBLE_TRANSPORT_MINIMUM) : base
}

function transportAllowance(input: PayInput, basic: number): number {
  if (input.usesOfficeTransport) return 0
  const base = transportBase(input, basic)
  return base + percentOf(base, DA_RATE.percent)
}

function houseRent(input: PayInput, basic: number): number {
  if (input.hasGovernmentHouse) return 0
  const { percent, minimum } = HRA_RULES[cityClassOf(input.city)]
  return Math.max(percentOf(basic, percent), minimum)
}

export function calculatePay(input: PayInput): PayResult {
  const basic = payStep(input.level, input.step)
  const da = percentOf(basic, DA_RATE.percent)
  const hra = houseRent(input, basic)
  const transport = transportAllowance(input, basic)
  const gross = basic + da + hra + transport
  const pension = percentOf(basic + da, PENSION_PERCENT)
  const health = input.hasHealthScheme ? HEALTH_RULES.find((rule) => levelNumber(input.level) <= rule.upToLevel)!.amount : 0
  const insurance = INSURANCE_RULES[payLevel(input.level).group]
  const tax = Math.round(yearlyTax(gross * MONTHS) / MONTHS)
  const deductions = pension + health + insurance + tax
  return { basic, da, hra, transport, gross, pension, health, insurance, tax, deductions, inHand: gross - deductions }
}

function slabTax(taxable: number): number {
  let tax = 0
  let from = 0
  for (const { upTo, percent } of TAX_RULES.slabs) {
    if (taxable <= from) break
    tax += ((Math.min(taxable, upTo) - from) * percent) / 100
    from = upTo
  }
  return tax
}

/** Just above the limit, tax plus surcharge grows no faster than the income above it. */
function withSurcharge(taxable: number, tax: number): number {
  const { above, percent } = TAX_RULES.surcharge
  if (taxable <= above) return tax
  return Math.min(tax * (1 + percent / 100), slabTax(above) + taxable - above)
}

/** New tax regime for salary only: just above the rebate limit, tax is never more than the income above it. */
export function yearlyTax(yearlyPay: number): number {
  const taxable = Math.max(0, yearlyPay - TAX_RULES.standardDeduction)
  if (taxable <= TAX_RULES.rebateUpTo) return 0
  const tax = Math.min(slabTax(taxable), taxable - TAX_RULES.rebateUpTo)
  return Math.round(withSurcharge(taxable, tax) * (1 + TAX_RULES.cessPercent / 100))
}

/** Basic pay under a fitment factor the visitor picks. Nothing is notified yet. */
export function whatIfBasic(basic: number, factor: number): number {
  return Math.round((basic * factor) / 100) * 100
}

export const formatRupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`
