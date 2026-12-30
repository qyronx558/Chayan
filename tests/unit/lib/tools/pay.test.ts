import { describe, expect, it } from "vitest"
import { calculatePay, cityClassOf, payStep, whatIfBasic, yearlyTax, type PayInput } from "@/lib/tools/pay"
import { PAY_LEVELS } from "@/lib/tools/pay-rules"

const input: PayInput = { level: "6", step: 1, city: "Delhi", hasDisability: false, hasGovernmentHouse: false, usesOfficeTransport: false, hasHealthScheme: true }
const pay = (patch: Partial<PayInput>) => calculatePay({ ...input, ...patch })

it("ends every pay level at the official maximum", () => {
  const tops = PAY_LEVELS.map(({ level, steps }) => payStep(level, steps))
  expect(tops).toEqual([56900, 63200, 69100, 81100, 92300, 112400, 142400, 151100, 167800, 177500, 208700, 209200, 215900, 216600, 218200])
  expect([1, 2, 3, 4, 5].map((step) => payStep("1", step))).toEqual([18000, 18500, 19100, 19700, 20300])
})

describe("calculatePay", () => {
  it("matches a level 6 entry in Delhi worked out by hand", () => {
    // DA 63% of 35400; HRA 30%; TA 3600 + 63%; pension 10% of 57702. Year: 74190 x 12 is under the rebate limit.
    expect(pay({})).toEqual({ basic: 35400, da: 22302, hra: 10620, transport: 5868, gross: 74190, pension: 5770, health: 450, insurance: 60, tax: 0, deductions: 6280, inHand: 67910 })
  })

  it("matches a level 1 entry in a small town worked out by hand", () => {
    // HRA is the 1800 floor's equal; TA 900 + 63%.
    expect(pay({ level: "1", city: "" })).toMatchObject({ basic: 18000, da: 11340, hra: 1800, transport: 1467, gross: 32607, pension: 2934, health: 250, insurance: 30, inHand: 29393 })
  })

  it("matches a level 10 entry in Lucknow worked out by hand", () => {
    // 56100 + 35343 + 11220 + 11736 = 114399 a month, 1372788 a year; taxable 1297788.
    // Slabs 60000 + 15% of 97788 = 74668.2, under the relief cap of 97788; with cess 77655, or 6471 a month.
    expect(pay({ level: "10", city: "Lucknow" })).toMatchObject({ hra: 11220, transport: 11736, gross: 114399, health: 650, insurance: 120, tax: 6471 })
  })

  it("follows the transport rules by level, pay and choice", () => {
    expect(pay({ level: "1" }).transport).toBe(2201)
    expect(payStep("1", 11)).toBeGreaterThanOrEqual(24200)
    expect(pay({ level: "1", step: 11 }).transport).toBe(5868)
    expect(pay({ level: "1", city: "", hasDisability: true }).transport).toBe(3668)
    expect(pay({ usesOfficeTransport: true }).transport).toBe(0)
  })

  it("leaves out what the visitor does not get", () => {
    expect(pay({ hasGovernmentHouse: true }).hra).toBe(0)
    expect(pay({ hasHealthScheme: false }).health).toBe(0)
  })
})

it("puts cities in the official class", () => {
  expect(["Mumbai", "Noida", "Patna", "Shillong", "Gaya"].map(cityClassOf)).toEqual(["X", "X", "Y", "Y", "Z"])
})

describe("yearlyTax", () => {
  it("is nil up to 12 lakh after the standard deduction", () => expect(yearlyTax(1_275_000)).toBe(0))
  it("takes no more than the extra income just above it", () => {
    expect(yearlyTax(1_285_000)).toBe(10_400)
    expect(yearlyTax(1_275_100)).toBe(104)
  })
  it("uses the slabs further up", () => {
    expect(yearlyTax(1_675_000)).toBe(124_800)
    expect(yearlyTax(2_475_000)).toBe(312_000)
  })
  it("adds the surcharge above 50 lakh with relief", () => {
    expect(yearlyTax(5_075_000)).toBe(1_123_200)
    expect(yearlyTax(5_085_000)).toBe(1_133_600)
    expect(yearlyTax(8_075_000)).toBe(Math.round(1_980_000 * 1.1 * 1.04))
  })
})

it("rounds a what-if basic pay to the nearest hundred", () => expect(whatIfBasic(18000, 2.57)).toBe(46300))
