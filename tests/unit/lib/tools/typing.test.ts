import { describe, expect, it } from "vitest"
import { alignWords, EXAM_TESTS, measureTyping } from "@/lib/tools/typing"
import { TYPING_PARAGRAPHS } from "@/lib/tools/typing-passages"
import { accuracyOf, applyInput, countKeys, expectedKey, mergeKeys, placeTyped, steadiness, strokesFor, timeline, weakestKeys, type Stroke } from "@/lib/tools/typing-session"
import { buildText, cleanOwnText, drill } from "@/lib/tools/typing-text"

const words = "one two three four five six".split(" ")

describe("typing speed", () => {
  it("agrees with SSC that 10,500 keys an hour is 35 words a minute", () => {
    const passage = Array.from({ length: 600 }, () => "word")
    expect(measureTyping(passage, "word ".repeat(350), 600)).toEqual({ wordsPerMinute: 35, keysPerHour: 10_500, mistakes: [] })
  })

  it("charges a skipped, extra or misspelt word only once and names it", () => {
    expect(alignWords(words, ["one", "three", "four", "five"])).toMatchObject({ words: 4, mistakes: [{ expected: "two", typed: null }] })
    expect(alignWords(words, ["one", "two", "extra", "three"])).toMatchObject({ words: 3, mistakes: [{ expected: null, typed: "extra" }] })
    expect(alignWords(words, ["one", "twoo", "three"]).mistakes).toEqual([{ expected: "two", typed: "twoo" }])
    expect(alignWords(words, ["one", "two", "thre"]).mistakes).toEqual([{ expected: "three", typed: "thre" }])
  })

  it("does not call words that were never reached skipped", () => {
    expect(alignWords(words, ["one", "two"]).mistakes).toEqual([])
    expect(alignWords(words, [])).toEqual({ keys: 0, words: 0, mistakes: [] })
  })

  it("ignores a word cut off by the clock, but not a wrong one", () => {
    expect(measureTyping(words, "one two thr", 60).mistakes).toEqual([])
    expect(measureTyping(words, "one two thx", 60).mistakes).toHaveLength(1)
  })

  it("gives nothing for random keys", () => {
    expect(measureTyping(words, "asdf qwer", 60)).toMatchObject({ wordsPerMinute: 0, keysPerHour: 0 })
  })
})

describe("key by key", () => {
  it("knows the next key", () => {
    expect(expectedKey(words, "")).toBe("o")
    expect(expectedKey(words, "one")).toBe(" ")
    expect(expectedKey(words, "one ")).toBe("t")
    expect(expectedKey(words, "onee")).toBeNull()
  })

  it("marks the wrong key at once and keeps it in the accuracy after a correction", () => {
    const strokes = [...strokesFor(words, "o", "o", 0), ...strokesFor(words, "ox", "x", 1), ...strokesFor(words, "on", "n", 2), ...strokesFor(words, "one", "e", 3)]
    expect(strokes.map((stroke) => stroke.isRight)).toEqual([true, false, true, true])
    expect(accuracyOf(strokes)).toBe(75)
    expect(weakestKeys(countKeys(strokes))).toEqual([{ key: "n", right: 1, wrong: 1 }])
  })

  it("finds its place again after skipped, extra and misspelt words", () => {
    expect(placeTyped(words, "one three fo")).toEqual(["one", "", "three", "fo"])
    expect(placeTyped(words, "one four fi")).toEqual(["one", "", "", "four", "fi"])
    expect(placeTyped(words, "one extra two th")).toEqual(["one", "two", "th"])
    expect(placeTyped(words, "one twoo three ")).toEqual(["one", "twoo", "three", ""])
    expect(expectedKey(words, "one three ")).toBe("f")
  })

  it("treats a space inside a word as a mistake", () => {
    expect(strokesFor(words, "on ", " ", 0)).toEqual([{ at: 0, expected: "e", isRight: false }])
  })

  it("ignores double and leading spaces, and can switch Backspace off", () => {
    expect(applyInput("one ", "one  ", true)).toEqual({ text: "one ", added: "" })
    expect(applyInput("", " ", true)).toEqual({ text: "", added: "" })
    expect(applyInput("one", "on", true)).toEqual({ text: "on", added: "" })
    expect(applyInput("one", "on", false)).toEqual({ text: "one", added: "" })
    expect(applyInput("one", "one t", false)).toEqual({ text: "one t", added: " t" })
  })

  it("puts speed and mistakes in the right part of the test", () => {
    const strokes: Stroke[] = [...Array(10)].map((_, i) => ({ at: i, expected: "a", isRight: i !== 9 }))
    const slices = timeline(strokes, 10)
    expect(slices).toHaveLength(5)
    expect(slices[0]).toMatchObject({ speed: 12, mistakes: 0 })
    expect(slices[4]).toMatchObject({ speed: 6, mistakes: 1 })
  })

  it("rates an even test 100 and an uneven one lower", () => {
    const slice = (speed: number) => ({ from: 0, to: 1, speed: 0, rawSpeed: speed, mistakes: 0 })
    expect(steadiness([slice(40), slice(40)])).toBe(100)
    expect(steadiness([slice(20), slice(60)])).toBe(50)
    expect(steadiness([slice(0)])).toBe(0)
  })

  it("lets old key counts fade", () => {
    expect(mergeKeys([{ key: "a", right: 300, wrong: 100 }], [{ key: "a", right: 10, wrong: 0 }])).toEqual([{ key: "a", right: 160, wrong: 50 }])
  })
})

describe("typing text", () => {
  it("is long enough, the same for one seed, and different for another", () => {
    for (const kind of ["sentences", "words", "numbers", "weak"] as const) {
      const text = buildText({ kind, keys: 500, seed: 3, weakKeys: ["q", "z"] })
      expect(text.join(" ").length).toBeGreaterThanOrEqual(495)
      expect(buildText({ kind, keys: 500, seed: 3, weakKeys: ["q", "z"] })).toEqual(text)
      expect(buildText({ kind, keys: 500, seed: 4, weakKeys: ["q", "z"] })).not.toEqual(text)
      for (const word of text) expect(word).toMatch(/^[\x21-\x7e]+$/)
    }
  })

  it("fills weak key practice with those keys", () => {
    for (const word of buildText({ kind: "weak", keys: 300, seed: 1, weakKeys: ["q", "z", "x"] })) expect(word).toMatch(/[qzx]/)
  })

  it("gives exam passages about the length in the notice", () => {
    for (const { keys } of EXAM_TESTS) expect(Math.abs(buildText({ kind: "sentences", keys, seed: 7 }).join(" ").length - keys)).toBeLessThan(20)
  })

  it("turns signs that are not on a keyboard into ones that are", () => {
    expect(cleanOwnText("\u201cIt\u2019s\u201d  a \u2013 test\u2026")).toEqual(['"It\'s"', "a", "-", "test..."])
  })

  it("drills even one word without repeating it back to back", () => {
    const text = drill(["zebra"], 200, 1)
    expect(text).toContain("zebra")
    text.forEach((word, i) => expect(word).not.toBe(text[i + 1]))
  })

  it("uses only characters found on a keyboard", () => {
    for (const paragraph of TYPING_PARAGRAPHS) expect(paragraph).toMatch(/^[\x20-\x7e]+$/)
  })
})
