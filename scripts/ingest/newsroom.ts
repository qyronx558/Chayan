import { z } from "zod"
import { findDisagreements, rulingSchema, settle, type CriticalFacts } from "../../src/lib/ingest/consensus"
import { buildUserPrompt, type ExtractInput, type Extractor } from "../../src/lib/ingest/extract"
import { groundExtraction, linkEvidence } from "../../src/lib/ingest/grounding"
import { printedUrls, unplacedDates } from "../../src/lib/ingest/printed-facts"
import { copiedRatio, MAX_COPIED_RATIO, MIN_SUMMARY_CHARS } from "../../src/lib/ingest/quality"
import { APPLY_MODES, llmExtractionSchema, NOTICE_TYPES, type LlmExtraction } from "../../src/lib/ingest/schema"
import type { ListingLink } from "../../src/lib/ingest/types"
import { LINK_ROLES, linkWithRole, type OfficialLink } from "../../src/lib/links/official-links"
import type { AskAgent } from "../agents/claude"
import { checkLinks } from "./link-check"

/** One notice on its way through the desk: read, link check, second reading, ruling, edit. */
export interface CaseFile {
  input: ExtractInput
  /** Links of the notice's web page. */
  links: ListingLink[]
}

export interface CaseResult {
  extraction: LlmExtraction
  confirmed: boolean
  provider: string
}

export interface NoticeDesk {
  concurrency: number
  read(file: CaseFile): Promise<CaseResult>
}

type CheckLinks = (links: OfficialLink[]) => Promise<OfficialLink[]>
type NoticeText = Pick<ExtractInput, "today" | "item" | "text" | "pdf">

/** An address the first reader named itself: it still has to be proven by the notice. */
const FIRST_READER = "named by the first reader"
const MAX_LINKS = 40
const MAX_NOTICE_CHARS = 28_000

const isoDay = z.preprocess((v) => (typeof v === "string" ? v.slice(0, 10) : null), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable())
const secondReadingSchema = z.object({
  kind: llmExtractionSchema.shape.kind,
  noticeType: z.enum(NOTICE_TYPES),
  lastDate: isoDay,
  startDate: isoDay,
  examDate: isoDay,
  totalVacancies: z.number().int().positive().nullable(),
  applyMode: z.enum(APPLY_MODES).nullable(),
})
const labelledLinksSchema = z.object({ links: z.array(z.object({ number: z.number().int(), role: z.enum(LINK_ROLES), label: z.string().max(120) })) })
const overviewSchema = z.object({ summary: z.string().min(MIN_SUMMARY_CHARS).max(1200) })

/** The Gemini / Groq way: one reading, so its posts always wait for review. */
export function singleReaderDesk(extractor: Extractor): NoticeDesk {
  return {
    concurrency: 1,
    read: async ({ input }) => ({ ...(await extractor.extract(input)), confirmed: false }),
  }
}

export function claudeDesk(ask: AskAgent, check: CheckLinks = checkLinks): NoticeDesk {
  return { concurrency: 3, read: (file) => readWithAgents(ask, check, file) }
}

async function readWithAgents(ask: AskAgent, check: CheckLinks, file: CaseFile): Promise<CaseResult> {
  const { input } = file
  const first = await readFacts(ask, input)
  if (first.kind === "irrelevant") return { extraction: first, confirmed: false, provider: "claude" }
  const second = await ask({ agent: "fact-checker", prompt: noticePrompt(input), schema: secondReadingSchema, pdfBase64: input.pdf?.base64 })
  const settled = await settleFacts(ask, input, first, second)
  if (!settled.agreed) throw new Error(`the two readings disagree and the notice does not settle it: ${settled.unclear.join(", ")}`)
  if (settled.extraction.kind === "irrelevant") return { extraction: settled.extraction, confirmed: true, provider: "claude" }
  const withLinks = await addLinks(ask, check, file, settled.extraction)
  return { extraction: await withOwnOverview(ask, input, withLinks), confirmed: true, provider: "claude" }
}

async function readFacts(ask: AskAgent, input: ExtractInput): Promise<LlmExtraction> {
  const read = (note: string) => ask({ agent: "notice-extractor", prompt: buildUserPrompt(input) + note, schema: llmExtractionSchema, pdfBase64: input.pdf?.base64 })
  const extraction = await read("")
  if (extraction.kind === "irrelevant" || !input.text) return extraction
  const missing = [
    ...unplacedDates(input.text, extraction, input.today).map((day) => `date ${day}`),
    ...groundExtraction(extraction, input.text, input.item.links).dropped.filter((field) => !LINK_FIELDS.has(field)).map((field) => `field ${field}`),
  ]
  if (!missing.length) return extraction
  return read(`\n\nA first reading had problems. Dates not used or explained, and fields whose value or quote was not found word for word in the notice: ${missing.join(", ")}. Read the notice again and return the complete, corrected result.`)
}

const LINK_FIELDS = new Set(["applyLink", "officialWebsite"])

function noticePrompt({ today, item, text }: NoticeText): string {
  const body = text ? `NOTICE TEXT:\n"""\n${text.slice(0, MAX_NOTICE_CHARS)}\n"""` : "NOTICE: see the attached PDF."
  return `TODAY: ${today}\n\nLISTING TITLE: ${item.title}\n\n${body}`
}

async function settleFacts(ask: AskAgent, input: ExtractInput, first: LlmExtraction, second: CriticalFacts) {
  const disagreements = findDisagreements(first, second)
  if (!disagreements.length) return settle(first, [], [])
  const prompt = `${noticePrompt(input)}\n\nDISAGREEMENTS:\n${JSON.stringify(disagreements, null, 1)}`
  const { rulings } = await ask({ agent: "referee", prompt, schema: rulingSchema, pdfBase64: input.pdf?.base64 })
  return settle(first, disagreements, rulings)
}

async function addLinks(ask: AskAgent, check: CheckLinks, { input, links }: CaseFile, extraction: LlmExtraction): Promise<LlmExtraction> {
  const own = [extraction.applyLink, extraction.officialWebsite].filter((url): url is string => url !== null).map((url) => ({ url, label: FIRST_READER }))
  const officialLinks = await findOfficialLinks({ input, links: [...own, ...links] }, ask, check)
  const applyRole = extraction.kind === "admissions" ? "admission" : "apply"
  return {
    ...extraction,
    officialLinks,
    applyLink: linkWithRole(officialLinks, applyRole)?.url ?? null,
    officialWebsite: linkWithRole(officialLinks, "website")?.url ?? extraction.officialWebsite,
  }
}

/** Labels the addresses of a notice by what they open and keeps those the notice really carries. */
export async function findOfficialLinks({ input, links }: { input: NoticeText; links: ListingLink[] }, ask: AskAgent, check: CheckLinks = checkLinks): Promise<OfficialLink[]> {
  const addresses = distinctLinks([...links.filter((link) => link.label === FIRST_READER), ...printedUrls(input.text).map((url) => ({ url, label: "printed in the notice" })), ...links])
  if (!addresses.length) return []
  const list = addresses.map(({ url, label }, index) => `${index + 1}. ${url} (${label || "no text"})`).join("\n")
  const answer = await ask({ agent: "link-finder", prompt: `${noticePrompt(input)}\n\nADDRESSES:\n${list}`, schema: labelledLinksSchema, pdfBase64: input.pdf?.base64 })
  const labelled = answer.links.flatMap(({ number, role, label }) => (addresses[number - 1] ? [{ role, label, url: addresses[number - 1].url }] : []))
  const isEvidenced = linkEvidence(input.text, [...links.filter((link) => link.label !== FIRST_READER), ...input.item.links])
  return check(input.text ? labelled.filter((link) => isEvidenced(link.url)) : labelled)
}

function distinctLinks(links: ListingLink[]): ListingLink[] {
  const byAddress = new Map<string, ListingLink>()
  for (const link of links) {
    const known = byAddress.get(link.url)
    if (!known || !known.label) byAddress.set(link.url, link)
  }
  return [...byAddress.values()].slice(0, MAX_LINKS)
}

async function withOwnOverview(ask: AskAgent, input: ExtractInput, extraction: LlmExtraction): Promise<LlmExtraction> {
  const current = extraction.summary ?? ""
  if (current.length >= MIN_SUMMARY_CHARS && copiedRatio(current, input.text) <= MAX_COPIED_RATIO) return extraction
  const { evidence: _evidence, leftOut: _leftOut, ...facts } = extraction
  const { summary } = await ask({ agent: "policy-editor", prompt: `VERIFIED FACTS:\n${JSON.stringify(facts, null, 1)}`, schema: overviewSchema })
  return { ...extraction, summary }
}
