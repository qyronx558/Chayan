import { describe, expect, it } from "vitest"
import { formatPercent, percentageFromCgpa, percentageOf, reaches } from "@/lib/tools/percentage"

describe("percentage", () => {
  it("adds all marks instead of averaging semesters", () => {
    expect(percentageOf([{ got: 90, outOf: 100 }, { got: 200, outOf: 400 }])).toBe(58)
  })

  it("does not round 59.99 or 59.996 up to 60", () => {
    expect(reaches(percentageOf([{ got: 5999, outOf: 10_000 }])!, 60)).toBe(false)
    const close = percentageOf([{ got: 59_996, outOf: 100_000 }])!
    expect(formatPercent(close)).toBe("60.00")
    expect(reaches(close, 60)).toBe(false)
  })

  it("counts exactly 60 and 55 as reached", () => {
    expect(reaches(percentageOf([{ got: 1.8, outOf: 3 }])!, 60)).toBe(true)
    expect(reaches(percentageFromCgpa(5.5, { multiplyBy: 10 })!, 55)).toBe(true)
  })

  it("uses the university's rule for CGPA", () => {
    expect(percentageFromCgpa(8.2, { multiplyBy: 9.5 })).toBe(77.9)
    expect(percentageFromCgpa(7.5, { multiplyBy: 10, subtract: 0.75 })).toBe(67.5)
  })

  it("has no answer without maximum marks or above 100 percent", () => {
    expect(percentageOf([])).toBeNull()
    expect(percentageFromCgpa(12, { multiplyBy: 10 })).toBeNull()
  })
})
