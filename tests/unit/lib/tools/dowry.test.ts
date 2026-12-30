import { describe, expect, it } from "vitest"
import { GROOM_QUESTIONS, judgeGift, minimumFine, monthlyInstalment, ownEarnings } from "@/lib/tools/dowry"
import { filmScenes, sceneAt } from "@/lib/tools/dowry-film"

describe("dowry law", () => {
  it("never puts a number on a groom or a bride", () => {
    expect(JSON.stringify(GROOM_QUESTIONS)).not.toMatch(/\d|₹|lakh|crore/)
  })

  it("calls anything asked for a demand, whatever the other answers are", () => {
    expect(judgeGift({ isAsked: "yes" })).toBe("demand")
    expect(judgeGift({ isAsked: "yes", isAgreed: "no", isListed: "yes", isModest: "yes" })).toBe("demand")
  })

  it("calls a deal to fix the marriage dowry even when nobody asked", () => {
    expect(judgeGift({ isAsked: "no", isAgreed: "yes" })).toBe("dowry")
  })

  it("allows only free, listed and modest presents", () => {
    const free = { isAsked: "no", isAgreed: "no" } as const
    expect(judgeGift({ ...free, isListed: "yes", isModest: "yes" })).toBe("allowed")
    expect(judgeGift({ ...free, isListed: "no", isModest: "yes" })).toBe("unclear")
    expect(judgeGift({ ...free, isListed: "yes", isModest: "no" })).toBe("unclear")
  })

  it("waits for the answers it needs", () => {
    expect(judgeGift({})).toBeNull()
    expect(judgeGift({ isAsked: "no" })).toBeNull()
    expect(judgeGift({ isAsked: "no", isAgreed: "no", isListed: "yes" })).toBeNull()
  })

  it("takes the higher of 15,000 rupees and the value as the least fine", () => {
    expect(minimumFine(5_000)).toBe(15_000)
    expect(minimumFine(15_000)).toBe(15_000)
    expect(minimumFine(500_000)).toBe(500_000)
  })

  it("adds up his own pay until he retires", () => {
    expect(ownEarnings(10_000, 58, 0)).toBe(240_000)
    expect(ownEarnings(10_000, 58, 10)).toBe(252_000)
    expect(ownEarnings(10_000, 60, 5)).toBe(0)
  })

  it("works out equal instalments", () => {
    expect(monthlyInstalment(100_000, 12, 1)).toBe(8885)
    expect(monthlyInstalment(120_000, 0, 1)).toBe(10_000)
  })
})

describe("the short film", () => {
  it("plays every scene in order and then ends", () => {
    const scenes = filmScenes({ job: "Government job" })
    const total = scenes.reduce((sum, scene) => sum + scene.seconds, 0)
    expect(total, "the video file is 30 seconds long").toBe(30)
    expect(sceneAt(scenes, 0)?.id).toBe("wedding")
    expect(sceneAt(scenes, scenes[0].seconds)?.id).toBe("demand")
    expect(sceneAt(scenes, total - 0.1)?.id).toBe("jail")
    expect(sceneAt(scenes, total)).toBeNull()
  })

  it("has its own line for every kind of work and never names an amount", () => {
    const jobs = GROOM_QUESTIONS[0].options
    const lines = jobs.map((job) => filmScenes({ job })[1].line)
    expect(new Set(lines).size).toBe(jobs.length)
    for (const line of lines) expect(line).not.toMatch(/\d|₹|lakh|crore/)
  })
})
