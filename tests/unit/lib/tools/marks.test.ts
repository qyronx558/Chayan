import { describe, expect, it } from "vitest"
import { formatMarks, PAPERS, scorePart, totalScore } from "@/lib/tools/marks"

const paper = (id: string) => PAPERS.find((entry) => entry.id === id)!
const total = (id: string, answers: [number, number][]) => totalScore(paper(id).parts.map((part, i) => scorePart(part, paper(id).penalty, { right: answers[i][0], wrong: answers[i][1] })))

describe("exam marks", () => {
  it.each([
    ["cgl-1", 100, 200], ["cgl-2", 130, 390], ["chsl-1", 100, 200], ["chsl-2", 120, 360], ["steno", 200, 200],
    ["si-1", 100, 100], ["si-2", 160, 320], ["po-pre", 100, 100], ["po-main", 170, 200], ["csa-pre", 100, 100], ["csa-main", 160, 200],
  ])("%s adds up to the notice's totals", (id, questions, marks) => {
    const counted = paper(id).parts.filter((part) => !part.isQualifying)
    expect(counted.reduce((sum, part) => sum + part.questions, 0)).toBe(questions)
    expect(total(id, paper(id).parts.map(() => [0, 0])).maximum).toBe(marks)
  })

  it("takes 0.50 for a wrong answer in CGL Tier I", () => {
    expect(total("cgl-1", [[20, 5], [15, 4], [18, 2], [22, 1]])).toMatchObject({ score: 144, lost: 6, right: 75, wrong: 12, skipped: 13 })
  })

  it("takes a quarter of the question's own marks in IBPS PO", () => {
    const score = total("po-pre", [[0, 0], [7, 4], [7, 4]])
    expect(formatMarks(score.score)).toBe(formatMarks(7 * (30 / 35) - 30 / 35 + 7 * (40 / 35) - 40 / 35))
  })

  it("keeps the qualifying computer test out of the total", () => {
    expect(total("cgl-2", [[10, 0], [0, 0], [0, 0], [0, 0], [20, 0]]).score).toBe(30)
  })

  it("allows a score below zero and notices too many answers", () => {
    expect(total("cgl-1", [[0, 4], [0, 0], [0, 0], [0, 0]]).score).toBe(-2)
    expect(scorePart(paper("cgl-1").parts[0], paper("cgl-1").penalty, { right: 20, wrong: 6 }).isTooMany).toBe(true)
  })
})
