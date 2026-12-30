import { TYPING_PARAGRAPHS } from "@/lib/tools/typing-passages"

export const TEXT_KINDS = [
  { value: "sentences", label: "Sentences" },
  { value: "words", label: "Common words" },
  { value: "numbers", label: "Numbers and signs" },
  { value: "weak", label: "My weak keys" },
  { value: "own", label: "My own text" },
] as const

export type TextKind = (typeof TEXT_KINDS)[number]["value"]

const COMMON_WORDS = "the and for are but not you all can her was one our out day get has him his how man new now old see two way who boy did its let put say she too use that with have this will your from they know want been good much some time very when come here just like long make many more only over such take than them well were about after again could every first found great house large learn never other place plant point right small sound spell still study their there these thing think three water where which world would write office report letter number public notice form paper answer question school state village district officer record service subject minute result become between change country different example follow government important interest letters morning nothing people perhaps picture possible present problem program quickly required several simple something station student system through together training travel without yesterday quality zero junior expert volume examine quiet project jacket kitchen vehicle weekly yellow fixed taxi oxygen maximum".split(" ")

/** Same seed, same text: the page built on the server and the one in the browser must agree. */
function randomFrom(seed: number): () => number {
  let state = (seed + 1) * 0x9e3779b9
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

const pick = <T>(items: readonly T[], random: () => number): T => items[Math.floor(random() * items.length)]

function fill(keys: number, next: () => string): string[] {
  const words: string[] = []
  for (let length = 0; length < keys; ) {
    const word = next()
    if (word === words[words.length - 1]) continue
    words.push(word)
    length += word.length + 1
  }
  return words
}

function sentences(keys: number, start: number): string[] {
  const words: string[] = []
  for (let index = start, length = 0; length < keys; index++) {
    for (const word of TYPING_PARAGRAPHS[index % TYPING_PARAGRAPHS.length].split(" ")) {
      if (length >= keys) break
      words.push(word)
      length += word.length + 1
    }
  }
  return words
}

const NUMBER_MAKERS: ((random: () => number) => string)[] = [
  (random) => String(Math.floor(random() * 9000) + 100),
  (random) => `${Math.floor(random() * 90) + 10},${String(Math.floor(random() * 1000)).padStart(3, "0")}`,
  (random) => `${String(Math.floor(random() * 28) + 1).padStart(2, "0")}/${String(Math.floor(random() * 12) + 1).padStart(2, "0")}/20${Math.floor(random() * 17) + 10}`,
  (random) => `${Math.floor(random() * 99) + 1}.${Math.floor(random() * 90) + 10}%`,
  (random) => `(${Math.floor(random() * 90) + 10})`,
  (random) => `${pick(COMMON_WORDS, random)}-${Math.floor(random() * 9) + 1};`,
]

/** Words full of the given keys, the fullest first in line. */
function wordsWith(weakKeys: string[]): string[] {
  const all = [...new Set([...COMMON_WORDS, ...TYPING_PARAGRAPHS.join(" ").toLowerCase().match(/[a-z]{3,}/g)!])]
  const weight = (word: string) => [...word].filter((letter) => weakKeys.includes(letter)).length / word.length
  return all.filter((word) => weight(word) > 0).sort((a, b) => weight(b) - weight(a)).slice(0, 60)
}

/** Curly quotes and long dashes are not on a keyboard. */
export const cleanOwnText = (text: string): string[] =>
  text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").split(/\s+/).filter(Boolean)

export interface TextRequest {
  kind: TextKind
  keys: number
  seed: number
  weakKeys?: string[]
  ownText?: string
}

export function buildText({ kind, keys, seed, weakKeys = [], ownText = "" }: TextRequest): string[] {
  const random = randomFrom(seed)
  if (kind === "own") return cleanOwnText(ownText)
  if (kind === "numbers") return fill(keys, () => (random() < 0.45 ? pick(NUMBER_MAKERS, random)(random) : pick(COMMON_WORDS, random)))
  const weakWords = kind === "weak" ? wordsWith(weakKeys) : []
  if (weakWords.length > 1) return fill(keys, () => pick(weakWords, random))
  if (kind === "sentences") return sentences(keys, seed)
  return fill(keys, () => pick(COMMON_WORDS, random))
}

/** The same few words again and again, mixed so that no word follows itself. */
export function drill(words: string[], keys: number, seed: number): string[] {
  const random = randomFrom(seed)
  const pool = [...new Set([...words, ...(words.length < 4 ? COMMON_WORDS.slice(0, 6) : [])])]
  return fill(keys, () => pick(pool, random))
}
