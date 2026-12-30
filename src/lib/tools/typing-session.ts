import { speedOf } from "@/lib/tools/typing"

/** One key press, compared with the key the passage wanted at that moment. */
export interface Stroke {
  /** Seconds since the first key. */
  at: number
  expected: string
  isRight: boolean
}

/** How many words in a row can be left out before the marking loses its place. */
const MAX_SKIPPED = 2

/**
 * What was typed for each word of the passage, up to the word being typed (the
 * last entry). Empty for a skipped word. After a skipped or extra word the
 * marking finds its place again, so one slip does not turn the rest wrong.
 */
export function placeTyped(words: string[], text: string): string[] {
  const typed = text.split(" ")
  const current = typed.pop()!
  const placed: string[] = []
  for (const word of typed) {
    const position = placed.length
    const isPreviousAgain = word !== words[position] && word === words[position - 1] && word !== placed[position - 1]
    if (isPreviousAgain) {
      placed[position - 1] = word
      continue
    }
    const skipped = word === words[position] ? 0 : words.slice(position + 1, position + 1 + MAX_SKIPPED).indexOf(word) + 1
    placed.push(...Array<string>(skipped).fill(""), word)
  }
  return [...placed, current]
}

/** The key that should come next, or null when the word already has too many letters. */
export function expectedKey(words: string[], text: string): string | null {
  const placed = placeTyped(words, text)
  const word = words[placed.length - 1]
  const letters = placed[placed.length - 1].length
  if (word === undefined || letters > word.length) return null
  return letters === word.length ? " " : word[letters]
}

/**
 * What the text becomes after an edit. A space always moves on to the next word,
 * so spaces before a word has begun are ignored.
 */
export function applyInput(previous: string, input: string, canGoBack: boolean): { text: string; added: string } {
  const text = input.replace(/\s+/g, " ").trimStart()
  if (!canGoBack && !text.startsWith(previous)) return { text: previous, added: "" }
  let same = 0
  while (same < previous.length && previous[same] === text[same]) same++
  return { text, added: text.slice(same) }
}

export function strokesFor(words: string[], text: string, added: string, at: number): Stroke[] {
  const before = text.length - added.length
  return [...added].map((key, index) => {
    const expected = expectedKey(words, text.slice(0, before + index))
    return { at, expected: expected ?? " ", isRight: key === expected }
  })
}

/** Right key presses out of all, 0 to 100. Mistakes that were corrected still count. */
export function accuracyOf(strokes: Stroke[]): number {
  if (strokes.length === 0) return 100
  return Math.floor((strokes.filter((stroke) => stroke.isRight).length / strokes.length) * 1000) / 10
}

export interface TimeSlice {
  from: number
  to: number
  /** Right keys only. */
  speed: number
  /** Every key, right or wrong. */
  rawSpeed: number
  mistakes: number
}

const MAX_SLICES = 30

export function timeline(strokes: Stroke[], seconds: number): TimeSlice[] {
  const count = Math.max(1, Math.min(MAX_SLICES, Math.floor(seconds / 2)))
  const step = seconds / count
  const slices = Array.from({ length: count }, (_, i) => ({ from: i * step, to: (i + 1) * step, right: 0, mistakes: 0 }))
  for (const { at, isRight } of strokes) {
    const slice = slices[Math.min(count - 1, Math.floor(at / step))]
    if (isRight) slice.right++
    else slice.mistakes++
  }
  return slices.map(({ from, to, right, mistakes }) => ({ from, to, mistakes, speed: speedOf(right, step), rawSpeed: speedOf(right + mistakes, step) }))
}

/** 100 when every part of the test had the same speed. Falls as the speed jumps around. */
export function steadiness(slices: TimeSlice[]): number {
  const mean = slices.reduce((sum, slice) => sum + slice.rawSpeed, 0) / slices.length
  if (!mean) return 0
  const variance = slices.reduce((sum, slice) => sum + (slice.rawSpeed - mean) ** 2, 0) / slices.length
  return Math.max(0, Math.round((1 - Math.sqrt(variance) / mean) * 100))
}

export interface KeyCount {
  key: string
  right: number
  wrong: number
}

const isKept = (key: string) => key !== " "

export function countKeys(strokes: Stroke[]): KeyCount[] {
  const counts = new Map<string, KeyCount>()
  for (const { expected, isRight } of strokes) {
    const key = expected.toLowerCase()
    if (!isKept(key)) continue
    const count = counts.get(key) ?? { key, right: 0, wrong: 0 }
    counts.set(key, { ...count, right: count.right + Number(isRight), wrong: count.wrong + Number(!isRight) })
  }
  return [...counts.values()]
}

/** Above this many presses, old ones are halved so that improvement shows. */
const KEEP_PRESSES = 300

export function mergeKeys(saved: KeyCount[], fresh: KeyCount[]): KeyCount[] {
  const merged = new Map(saved.map((count) => [count.key, count]))
  for (const { key, right, wrong } of fresh) {
    const old = merged.get(key) ?? { key, right: 0, wrong: 0 }
    const share = old.right + old.wrong > KEEP_PRESSES ? 0.5 : 1
    merged.set(key, { key, right: Math.round(old.right * share) + right, wrong: Math.round(old.wrong * share) + wrong })
  }
  return [...merged.values()]
}

export const missRate = ({ right, wrong }: KeyCount): number => (right + wrong ? wrong / (right + wrong) : 0)

/** The keys missed most often, worst first. */
export const weakestKeys = (counts: KeyCount[], limit = 5): KeyCount[] =>
  counts.filter((count) => count.wrong > 0).sort((a, b) => missRate(b) - missRate(a) || b.wrong - a.wrong).slice(0, limit)
