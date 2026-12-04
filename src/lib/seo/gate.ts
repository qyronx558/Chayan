import { auditDoc } from "./audit"
import { isThinJob } from "@/lib/ingest/quality"
import type { SeoDoc, SeoEntityType } from "./types"

/**
 * SEO quality gate for the content bot: an auto-approvable import row must also
 * reach the super admin's minimum SEO score, otherwise it waits in review.
 * Pure (no I/O) so the ingest batch stays a single DB burst.
 */

const KIND_TO_TYPE: Record<string, SeoEntityType> = {
  jobs: "JOB",
  results: "RESULT",
  "admit-cards": "ADMIT_CARD",
  "answer-keys": "ANSWER_KEY",
  admissions: "ADMISSION",
  syllabus: "SYLLABUS",
}

const str = (v: unknown) => (typeof v === "string" ? v : v === null || v === undefined ? "" : String(v))
const has = (v: unknown) => str(v).trim().length > 0

function toDate(v: unknown): Date | null {
  if (!v) return null
  const d = v instanceof Date ? v : new Date(str(v))
  return Number.isNaN(d.getTime()) ? null : d
}

export function gateScore(kind: string, row: Record<string, unknown>): number | null {
  const type = KIND_TO_TYPE[kind]
  if (!type) return null
  const title = str(row.title)
  const body = ["summary", "description", "education", "ageLimit", "applicationFee", "selectionProcess", "salary", "howToApply", "subjects"]
    .map((k) => str(row[k]))
    .filter(Boolean)
    .join("\n")
  const date = toDate(row.lastDate) ?? toDate(row.resultDate) ?? toDate(row.examDate) ?? toDate(row.startDate)
  const link = str(row.officialNotification) || str(row.pdfUrl) || str(row.downloadUrl) || str(row.officialWebsite) || str(row.applyLink)
  const now = new Date()
  const doc: SeoDoc = {
    type,
    id: "gate",
    slug: "gate",
    path: "/gate",
    title,
    live: false,
    body,
    summary: str(row.summary) || str(row.description),
    metaTitle: title,
    metaDescription: (str(row.summary) || str(row.description) || title).slice(0, 160),
    autoDescription: false,
    faqCount: 0,
    noindex: false,
    hasImage: false,
    primaryDate: date,
    closesAt: type === "JOB" || type === "ADMISSION" ? toDate(row.lastDate) : null,
    officialLink: link || null,
    facts:
      type === "JOB"
        ? { vacancies: has(row.totalVacancies), lastDate: has(row.lastDate), fee: has(row.applicationFee), age: has(row.ageLimit), education: has(row.education), selection: has(row.selectionProcess) }
        : { date: !!date, link: !!link, description: body.length > 40 },
    schemaMissing: [],
    thin: type === "JOB" ? isThinJob(row) : false,
    updatedAt: now,
    createdAt: now,
    vars: { title, type, site: "ChayanJobs" },
  }
  return auditDoc(doc, now).seoScore
}

export function passesGate(kind: string, row: Record<string, unknown>, gate: { enabled: boolean; minScore: number }): boolean {
  if (!gate.enabled) return true
  const score = gateScore(kind, row)
  return score === null || score >= gate.minScore
}
