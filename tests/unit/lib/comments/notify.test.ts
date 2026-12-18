import { describe, expect, it } from "vitest"
import { isMentioned } from "@/lib/comments/notify"

describe("isMentioned", () => {
  it("finds a mention anywhere in the text", () => {
    expect(isMentioned("thanks @meera for the link", "Meera")).toBe(true)
    expect(isMentioned("@meera", "Meera")).toBe(true)
    expect(isMentioned("ask @meera, she knows", "Meera")).toBe(true)
  })

  it("accepts the full name or the first name", () => {
    expect(isMentioned("cc @ravi kumar please", "Ravi Kumar")).toBe(true)
    expect(isMentioned("cc @ravi please", "Ravi Kumar")).toBe(true)
  })

  it("does not match a longer handle or a missing @", () => {
    expect(isMentioned("hi @meeraj", "Meera")).toBe(false)
    expect(isMentioned("meera said so", "Meera")).toBe(false)
  })

  it("ignores names too short or empty to mention, and escapes regex characters", () => {
    expect(isMentioned("@a hello", "A")).toBe(false)
    expect(isMentioned("@x", null)).toBe(false)
    expect(isMentioned("hi @j.k.", "J.K.")).toBe(true)
    expect(isMentioned("hi @jxk", "J.K.")).toBe(false)
  })
})
