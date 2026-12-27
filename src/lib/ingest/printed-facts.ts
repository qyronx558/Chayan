import { parseIndianDate, toAsciiDigits } from "@/lib/dates"

const NUMERIC_DATE = /(?<!\d)\d{1,2}\s?[./-]\s?\d{1,2}\s?[./-]\s?(?:20)?\d{2}(?!\d)/g
const WRITTEN_DATE = /(?<!\d)\d{1,2}(?:st|nd|rd|th)?[\s,.-]+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s,.-]+20\d{2}(?!\d)/gi
const PRINTED_URL = /(?:https?:\/\/|www\.)[^\s<>"'()[\]{}|]+/gi
const TRAILING_PUNCTUATION = /[.,;:!?*]+$/

export function withoutNumericDates(text: string): string {
  return toAsciiDigits(text).replace(NUMERIC_DATE, " ")
}

/** Every calendar day printed in the text, as YYYY-MM-DD, oldest first. */
export function printedDates(text: string): string[] {
  const ascii = toAsciiDigits(text)
  const matches = [...(ascii.match(NUMERIC_DATE) ?? []), ...(ascii.match(WRITTEN_DATE) ?? [])]
  const days = matches.map((raw) => parseIndianDate(raw.replace(/\s*([./-])\s*/g, "$1"))).filter((day): day is string => day !== null)
  return [...new Set(days)].sort()
}

export function printedUrls(text: string): string[] {
  const urls = (text.match(PRINTED_URL) ?? []).map((raw) => raw.replace(TRAILING_PUNCTUATION, ""))
  return [...new Set(urls.map((url) => (/^https?:/i.test(url) ? url : `https://${url}`)))]
}

interface PlacedDates {
  startDate: string | null
  lastDate: string | null
  examDate: string | null
  resultDate: string | null
  importantDates: { date: string }[] | null
  leftOut: { value: string }[]
}

/** Coming dates that the notice prints but the extraction neither used nor explained. */
export function unplacedDates(text: string, extraction: PlacedDates, today: string): string[] {
  const { startDate, lastDate, examDate, resultDate, importantDates, leftOut } = extraction
  const mentioned = [...(importantDates ?? []).map((row) => row.date), ...leftOut.map((entry) => entry.value)]
  const placed = new Set([startDate, lastDate, examDate, resultDate, ...mentioned.flatMap((raw) => [parseIndianDate(raw), ...printedDates(raw)])])
  return printedDates(text).filter((day) => day >= today && !placed.has(day))
}
