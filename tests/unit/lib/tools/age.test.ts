import { describe, expect, it } from "vitest"
import { addMonths, addYears, ageOn, birthWindow, isInWindow, isIsoDay, lastDayBelow, todayInIndia } from "@/lib/tools/age"

describe("ageOn", () => {
  it.each([
    ["1999-08-01", "2026-08-01", { years: 27, months: 0, days: 0 }],
    ["1999-08-02", "2026-08-01", { years: 26, months: 11, days: 30 }],
    ["2000-02-29", "2026-02-28", { years: 25, months: 11, days: 30 }],
    ["2000-02-29", "2026-03-01", { years: 26, months: 0, days: 1 }],
    ["2000-01-31", "2000-03-01", { years: 0, months: 1, days: 1 }],
  ])("born %s, on %s", (birth, on, age) => expect(ageOn(birth, on)).toEqual(age))

  it("gives nothing for a birth date after the day or a date that does not exist", () => {
    expect(ageOn("2027-01-01", "2026-01-01")).toBeNull()
    expect(ageOn("2001-02-29", "2026-01-01")).toBeNull()
  })
})

describe("birthWindow", () => {
  it("matches the birth dates printed in the notices", () => {
    expect(birthWindow(18, 27, "2026-08-01")).toEqual({ from: "1999-08-02", to: "2008-08-01" })
    expect(birthWindow(20, 30, "2026-07-01")).toEqual({ from: "1996-07-02", to: "2006-07-01" })
    expect(birthWindow(21, 32, "2026-08-01")).toEqual({ from: "1994-08-02", to: "2005-08-01" })
  })

  it("leaves a side open without a limit", () => {
    const window = birthWindow(null, 40, "2026-01-01")
    expect(window.to).toBeNull()
    expect(isInWindow("2020-01-01", window)).toBe(true)
  })

  it("agrees with the age for every birth date around the limits", () => {
    for (const on of ["2026-02-28", "2028-02-29", "2026-08-01"]) {
      const window = birthWindow(18, 27, on)
      for (const birth of [addYears(on, -27), addMonths(on, -27 * 12 + 1), addYears(on, -18), addMonths(on, -18 * 12 + 1)]) {
        const { years } = ageOn(birth, on)!
        expect(isInWindow(birth, window), `${birth} on ${on}`).toBe(years >= 18 && years < 27)
      }
    }
  })
})

it("finds the last day under a limit", () => {
  expect(lastDayBelow("1999-08-02", 27)).toBe("2026-08-01")
  expect(lastDayBelow("2000-02-29", 27)).toBe("2027-02-27")
})

it("knows real days and today in India", () => {
  expect(isIsoDay("2024-02-29")).toBe(true)
  expect(isIsoDay("0201-05-10")).toBe(false)
  expect(todayInIndia(new Date("2026-12-30T19:00:00Z"))).toBe("2026-12-31")
})
