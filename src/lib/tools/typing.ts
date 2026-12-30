import { NOTICES } from "@/lib/tools/notices"
import type { RuleSource } from "@/lib/tools/source"

/** SSC equates 35 words a minute with 10,500 key depressions an hour: five keys a word. */
const KEYS_PER_WORD = 5

export interface ExamTest {
  id: string
  label: string
  minutes: number
  /** About how long the passage is. */
  keys: number
  /** Speed the notice asks for, in key depressions an hour. */
  targetPerHour: number
  targetText: string
  source: RuleSource
}

export const EXAM_TESTS: ExamTest[] = [
  { id: "chsl-ldc", label: "SSC CHSL, LDC and JSA", minutes: 10, keys: 4000, targetPerHour: 10_500, targetText: "35 words a minute", source: NOTICES.chsl },
  { id: "chsl-deo", label: "SSC CHSL, Data Entry Operator", minutes: 15, keys: 2200, targetPerHour: 8_000, targetText: "8,000 key depressions an hour", source: NOTICES.chsl },
  { id: "chsl-deo-high", label: "SSC CHSL, DEO in listed ministries", minutes: 15, keys: 4000, targetPerHour: 15_000, targetText: "15,000 key depressions an hour", source: NOTICES.chsl },
  { id: "cgl-dest", label: "SSC CGL, data entry test", minutes: 15, keys: 2000, targetPerHour: 8_000, targetText: "about 2,000 key depressions in 15 minutes", source: NOTICES.cgl },
]

export const splitWords = (text: string): string[] => text.split(/\s+/).filter(Boolean)

/** A word typed wrongly. `typed` is null when it was skipped, `expected` is null when it was extra. */
export interface Mistake {
  expected: string | null
  typed: string | null
}

/**
 * Lines the typed words up with the passage so that a skipped or extra word
 * costs only itself. Picks the match that keeps the most keys.
 */
export function alignWords(passage: string[], typed: string[]): { keys: number; words: number; mistakes: Mistake[] } {
  const source = passage.slice(0, typed.length * 2 + 20)
  const width = typed.length + 1
  const best = new Int32Array((source.length + 1) * width)
  for (let s = 1; s <= source.length; s++)
    for (let t = 1; t < width; t++) {
      const skip = Math.max(best[(s - 1) * width + t], best[s * width + t - 1])
      const match = source[s - 1] === typed[t - 1] ? best[(s - 1) * width + t - 1] + source[s - 1].length + 1 : 0
      best[s * width + t] = Math.max(skip, match)
    }

  const mistakes: Mistake[] = []
  let words = 0
  let missed: string[] = []
  let extra: string[] = []
  // Words of the passage after the last typed one were not reached, so they are not skipped words.
  let isEnd = true
  const close = () => {
    const pairs = isEnd ? extra.length : Math.max(missed.length, extra.length)
    missed.reverse()
    extra.reverse()
    const group = Array.from({ length: pairs }, (_, i): Mistake => ({ expected: missed[i] ?? null, typed: extra[i] ?? null }))
    mistakes.unshift(...group)
    missed = []
    extra = []
    isEnd = false
  }
  for (let s = source.length, t = typed.length; s > 0 || t > 0; ) {
    const here = best[s * width + t]
    // Leaving a word out first matches repeated words to their earliest place in the passage.
    if (s > 0 && here === best[(s - 1) * width + t]) missed.push(source[--s])
    else if (s > 0 && t > 0 && source[s - 1] === typed[t - 1] && here === best[(s - 1) * width + t - 1] + source[s - 1].length + 1) {
      close()
      words++
      s--
      t--
    } else extra.push(typed[--t])
  }
  close()
  return { keys: best[source.length * width + typed.length], words, mistakes }
}

export interface TypingResult {
  wordsPerMinute: number
  keysPerHour: number
  mistakes: Mistake[]
}

const floorTo1 = (value: number) => Math.floor(value * 10 + 1e-9) / 10

export const speedOf = (keys: number, seconds: number): number => (seconds > 0 ? floorTo1((keys / KEYS_PER_WORD / seconds) * 60) : 0)

export function measureTyping(passage: string[], text: string, seconds: number): TypingResult {
  const typed = splitWords(text)
  const last = typed[typed.length - 1]
  const reached = passage[typed.length - 1]
  // Time ran out inside a word that was right so far: it counts neither way.
  if (last && !/\s$/.test(text) && reached !== last && reached?.startsWith(last)) typed.pop()
  const aligned = alignWords(passage, typed)
  // The last word has no space after it unless one was typed.
  const keys = Math.min(aligned.keys, text.length)
  return { wordsPerMinute: speedOf(keys, seconds), keysPerHour: Math.floor((keys / seconds) * 3600), mistakes: aligned.mistakes }
}
