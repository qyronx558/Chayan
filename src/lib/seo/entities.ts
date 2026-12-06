import { prisma } from "@/lib/prisma"
import { formatDate } from "@/lib/utils"
import { isThinJob } from "@/lib/ingest/quality"
import { stripHtml } from "./audit"
import { resolveMeta } from "./templates"
import { seoPath, SEO_ENTITY_LABEL, type FaqItem, type SeoDoc, type SeoEntityType, type SeoTemplates, type TemplateVars } from "./types"

/**
 * Loads content of every type and reduces it to SeoDoc. Selects only the columns the
 * audit needs and pages through rows by id, so a full scan never holds a whole table.
 */

export const SITE_NAME = "ChayanJobs"
const DESC_MAX = 160

export interface Override {
  metaTitle: string | null
  metaDescription: string | null
  focusKeyword: string | null
  noindex: boolean
  tldr: string | null
  faq: unknown
}

export function faqList(v: unknown): FaqItem[] {
  if (!Array.isArray(v)) return []
  return v
    .filter((x): x is FaqItem => !!x && typeof x === "object" && typeof (x as FaqItem).q === "string" && typeof (x as FaqItem).a === "string")
    .filter((x) => x.q.trim() && x.a.trim())
}

/** Stored related links, keeping only well-formed site paths. */
export function linkList(v: unknown): { path: string; title: string }[] {
  if (!Array.isArray(v)) return []
  return v.filter(
    (x): x is { path: string; title: string } =>
      !!x && typeof x === "object" && typeof (x as { path?: unknown }).path === "string" && (x as { path: string }).path.startsWith("/") && !(x as { path: string }).path.startsWith("//") && typeof (x as { title?: unknown }).title === "string"
  )
}

function yearOf(title: string, d: Date): string {
  return title.match(/\b(20\d\d)\b/)?.[1] ?? String(d.getFullYear())
}

function autoDesc(text: string): string {
  const t = text.replace(/\s+/g, " ").trim()
  return t.length > DESC_MAX ? `${t.slice(0, DESC_MAX - 1).replace(/\s\S*$/, "")}…` : t
}

interface Base {
  type: SeoEntityType
  id: string
  slug: string
  title: string
  live: boolean
  body: string
  summary?: string | null
  fallbackDescription: string
  hasImage?: boolean
  primaryDate?: Date | null
  closesAt?: Date | null
  officialLink?: string | null
  facts: Record<string, boolean>
  schemaMissing: string[]
  thin?: boolean
  linked?: boolean
  updatedAt: Date
  createdAt: Date
  vars: Omit<TemplateVars, "site" | "type" | "title">
}

export function buildDoc(b: Base, override: Override | undefined, templates: SeoTemplates): SeoDoc {
  const vars: TemplateVars = { ...b.vars, title: b.title, type: SEO_ENTITY_LABEL[b.type], site: SITE_NAME }
  const meta = resolveMeta(b.type, vars, override, templates, { title: b.title, description: b.fallbackDescription || null })
  return {
    type: b.type,
    id: b.id,
    slug: b.slug,
    path: seoPath(b.type, b.slug),
    title: b.title,
    live: b.live,
    body: b.body,
    summary: b.summary,
    metaTitle: meta.title,
    metaDescription: meta.description ?? "",
    autoDescription: meta.descriptionSource === "page",
    focusKeyword: override?.focusKeyword ?? null,
    tldr: override?.tldr ?? null,
    faqCount: faqList(override?.faq).length,
    noindex: override?.noindex ?? false,
    hasImage: b.hasImage ?? false,
    primaryDate: b.primaryDate ?? null,
    closesAt: b.closesAt ?? null,
    officialLink: b.officialLink ?? null,
    facts: b.facts,
    schemaMissing: b.schemaMissing,
    thin: b.thin ?? false,
    linked: b.linked,
    updatedAt: b.updatedAt,
    createdAt: b.createdAt,
    vars,
  }
}

const has = (v: unknown) => v !== null && v !== undefined && !(typeof v === "string" && !v.trim())
const missing = (pairs: [string, unknown][]) => pairs.filter(([, v]) => !has(v)).map(([k]) => k)

export interface LoadOptions {
  /** Only rows created/updated after this instant (incremental scan). */
  since?: Date | null
  /** Max rows for this type. */
  limit: number
  /** Rows per DB round trip. */
  pageSize?: number
  /** Exact rows (editor, rewrite); ignores since and live filters. */
  ids?: string[]
}

/** where clause for a loader: exact ids, else rows changed after `since`. */
function changed(opts: LoadOptions, field: "updatedAt" | "createdAt", base: Record<string, unknown> = {}) {
  if (opts.ids) return { id: { in: opts.ids } }
  return { ...base, ...(opts.since ? { [field]: { gt: opts.since } } : {}) }
}

type Loader = (opts: LoadOptions) => AsyncGenerator<Base[]>

async function* paged<T extends { id: string }>(fetch: (cursor: string | undefined, take: number) => Promise<T[]>, opts: LoadOptions, map: (r: T) => Base): AsyncGenerator<Base[]> {
  const pageSize = Math.min(opts.pageSize ?? 400, opts.limit)
  let cursor: string | undefined
  let seen = 0
  while (seen < opts.limit) {
    const rows = await fetch(cursor, Math.min(pageSize, opts.limit - seen))
    if (!rows.length) break
    seen += rows.length
    cursor = rows[rows.length - 1].id
    yield rows.map(map)
    if (rows.length < pageSize) break
  }
}

const page = (cursor: string | undefined, take: number) => ({ take, orderBy: { id: "asc" as const }, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) })

const LOADERS: Record<SeoEntityType, Loader> = {
  JOB: (opts) =>
    paged(
      (c, t) =>
        prisma.job.findMany({
          ...page(c, t),
          where: changed(opts, "updatedAt"),
          select: {
            id: true, slug: true, title: true, moderation: true, status: true, summary: true, totalVacancies: true, education: true,
            ageLimit: true, applicationFee: true, selectionProcess: true, salary: true, howToApply: true, importantDates: true,
            lastDate: true, startDate: true, officialNotification: true, officialWebsite: true, applyLink: true, location: true,
            stateId: true, jobLevel: true, updatedAt: true, createdAt: true,
            department: { select: { name: true } }, state: { select: { name: true } },
          },
        }),
      opts,
      (j) => ({
        type: "JOB",
        id: j.id,
        slug: j.slug,
        title: j.title,
        live: j.moderation === "APPROVED",
        body: [j.summary, j.education, j.ageLimit, j.applicationFee, j.selectionProcess, j.salary, j.howToApply].filter(Boolean).join("\n"),
        summary: j.summary,
        fallbackDescription: autoDesc(j.summary || `${j.title} - ${j.department.name}${j.totalVacancies ? ` | ${j.totalVacancies} posts` : ""}${j.lastDate ? ` | Last date ${formatDate(j.lastDate)}` : ""}`),
        primaryDate: j.lastDate ?? j.startDate,
        closesAt: j.lastDate,
        officialLink: j.officialNotification || j.officialWebsite || j.applyLink,
        facts: {
          vacancies: has(j.totalVacancies), lastDate: has(j.lastDate), fee: has(j.applicationFee), age: has(j.ageLimit),
          education: has(j.education), selection: has(j.selectionProcess), salary: has(j.salary), howToApply: has(j.howToApply),
        },
        schemaMissing: missing([
          ["validThrough", j.lastDate],
          ["jobLocation", j.stateId || j.location || (j.jobLevel === "CENTRAL" ? "India" : null)],
          ["baseSalary", j.salary],
        ]),
        thin: isThinJob(j),
        updatedAt: j.updatedAt,
        createdAt: j.createdAt,
        vars: {
          organization: j.department.name, state: j.state?.name ?? null, year: yearOf(j.title, j.createdAt),
          lastDate: j.lastDate ? formatDate(j.lastDate) : null, vacancies: j.totalVacancies ? String(j.totalVacancies) : null,
        },
      })
    ),

  PRIVATE_JOB: (opts) =>
    paged(
      (c, t) =>
        prisma.privateJob.findMany({
          ...page(c, t),
          // Private jobs can number in the hundreds of thousands: only live ones, most viewed first is done by the caller's limit.
          where: changed(opts, "updatedAt", { status: "ACTIVE", moderation: "APPROVED" }),
          select: {
            id: true, slug: true, title: true, description: true, status: true, moderation: true, location: true, city: true, remotePolicy: true, salary: true,
            salaryMin: true, experience: true, qualification: true, skills: true, lastDate: true, expiresAt: true, applicationUrl: true,
            sourceUrl: true, vacancies: true, updatedAt: true, createdAt: true, company: { select: { name: true, logo: true } },
          },
        }),
      opts,
      (p) => {
        const text = stripHtml(p.description)
        return {
          type: "PRIVATE_JOB",
          id: p.id,
          slug: p.slug,
          title: p.title,
          live: p.status === "ACTIVE" && p.moderation === "APPROVED",
          body: text,
          summary: null,
          fallbackDescription: autoDesc(text || `${p.title} at ${p.company.name}${p.location ? `, ${p.location}` : ""}`),
          hasImage: !!p.company.logo,
          primaryDate: p.lastDate ?? p.createdAt,
          closesAt: p.lastDate ?? p.expiresAt,
          officialLink: p.applicationUrl || p.sourceUrl,
          facts: {
            salary: has(p.salary) || has(p.salaryMin), experience: has(p.experience), qualification: has(p.qualification),
            skills: p.skills.length > 0, location: has(p.city) || has(p.location) || !!p.remotePolicy, lastDate: has(p.lastDate),
          },
          schemaMissing: missing([
            ["validThrough", p.lastDate ?? p.expiresAt],
            ["jobLocation", p.city || p.location || p.remotePolicy],
            ["baseSalary", p.salaryMin ?? p.salary],
            ["description", text.length >= 100 ? text : null],
          ]),
          updatedAt: p.updatedAt,
          createdAt: p.createdAt,
          vars: {
            organization: p.company.name, state: p.city ?? p.location, year: yearOf(p.title, p.createdAt),
            lastDate: p.lastDate ? formatDate(p.lastDate) : null, vacancies: p.vacancies ? String(p.vacancies) : null,
          },
        }
      }
    ),

  RESULT: (opts) =>
    paged(
      (c, t) =>
        prisma.result.findMany({
          ...page(c, t),
          where: changed(opts, "createdAt"),
          select: { id: true, slug: true, title: true, description: true, moderation: true, pdfUrl: true, resultDate: true, jobId: true, createdAt: true, department: { select: { name: true } } },
        }),
      opts,
      (r) => govDoc("RESULT", r, { date: r.resultDate, link: r.pdfUrl, missing: missing([["resultDate", r.resultDate], ["resultLink", r.pdfUrl]]) })
    ),

  ADMIT_CARD: (opts) =>
    paged(
      (c, t) =>
        prisma.admitCard.findMany({
          ...page(c, t),
          where: changed(opts, "createdAt"),
          select: { id: true, slug: true, title: true, description: true, moderation: true, downloadUrl: true, examDate: true, jobId: true, createdAt: true, department: { select: { name: true } } },
        }),
      opts,
      (r) => govDoc("ADMIT_CARD", r, { date: r.examDate, link: r.downloadUrl, missing: missing([["examDate", r.examDate], ["downloadLink", r.downloadUrl]]) })
    ),

  ANSWER_KEY: (opts) =>
    paged(
      (c, t) =>
        prisma.answerKey.findMany({
          ...page(c, t),
          where: changed(opts, "createdAt"),
          select: { id: true, slug: true, title: true, description: true, moderation: true, pdfUrl: true, jobId: true, createdAt: true, department: { select: { name: true } } },
        }),
      opts,
      (r) => govDoc("ANSWER_KEY", r, { date: r.createdAt, link: r.pdfUrl, missing: missing([["answerKeyLink", r.pdfUrl]]) })
    ),

  ADMISSION: (opts) =>
    paged(
      (c, t) =>
        prisma.admission.findMany({
          ...page(c, t),
          where: changed(opts, "createdAt"),
          select: { id: true, slug: true, title: true, description: true, moderation: true, pdfUrl: true, lastDate: true, startDate: true, applicationFee: true, createdAt: true, department: { select: { name: true } } },
        }),
      opts,
      (r) => ({
        ...govDoc("ADMISSION", { ...r, jobId: undefined }, { date: r.lastDate ?? r.startDate, link: r.pdfUrl, missing: missing([["lastDate", r.lastDate], ["notificationLink", r.pdfUrl]]) }),
        closesAt: r.lastDate,
        facts: { lastDate: has(r.lastDate), startDate: has(r.startDate), fee: has(r.applicationFee), link: has(r.pdfUrl), description: has(r.description) },
        vars: { organization: r.department.name, year: yearOf(r.title, r.createdAt), lastDate: r.lastDate ? formatDate(r.lastDate) : null },
      })
    ),

  SYLLABUS: (opts) =>
    paged(
      (c, t) =>
        prisma.syllabus.findMany({
          ...page(c, t),
          where: changed(opts, "createdAt"),
          select: { id: true, slug: true, title: true, description: true, moderation: true, pdfUrl: true, subjects: true, jobId: true, createdAt: true, department: { select: { name: true } } },
        }),
      opts,
      (r) => ({
        ...govDoc("SYLLABUS", r, { date: r.createdAt, link: r.pdfUrl, missing: missing([["syllabusPdf", r.pdfUrl], ["subjects", r.subjects]]) }),
        body: [stripHtml(r.description), r.subjects].filter(Boolean).join("\n"),
      })
    ),

  BLOG: (opts) =>
    paged(
      (c, t) =>
        prisma.blogPost.findMany({
          ...page(c, t),
          where: changed(opts, "updatedAt"),
          select: { id: true, slug: true, title: true, excerpt: true, content: true, image: true, published: true, moderation: true, author: true, updatedAt: true, createdAt: true },
        }),
      opts,
      (b) => {
        const text = stripHtml(b.content)
        return {
          type: "BLOG",
          id: b.id,
          slug: b.slug,
          title: b.title,
          live: b.published && b.moderation === "APPROVED",
          body: text,
          summary: b.excerpt,
          fallbackDescription: autoDesc(b.excerpt || text),
          hasImage: !!b.image,
          primaryDate: b.updatedAt,
          officialLink: null,
          facts: { excerpt: has(b.excerpt), image: has(b.image), author: has(b.author) },
          schemaMissing: missing([["image", b.image]]),
          updatedAt: b.updatedAt,
          createdAt: b.createdAt,
          vars: { organization: b.author, year: yearOf(b.title, b.createdAt) },
        }
      }
    ),
}

type GovRow = { id: string; slug: string; title: string; description: string | null; moderation: string; jobId?: string | null; createdAt: Date; department: { name: string } }

function govDoc(type: SeoEntityType, r: GovRow, x: { date: Date | null; link: string | null; missing: string[] }): Base {
  const text = stripHtml(r.description)
  return {
    type,
    id: r.id,
    slug: r.slug,
    title: r.title,
    live: r.moderation === "APPROVED",
    body: text,
    summary: null,
    fallbackDescription: autoDesc(`${r.title} - ${r.department.name}${text ? ` | ${text}` : ""}`),
    primaryDate: x.date,
    officialLink: x.link,
    facts: { date: has(x.date), link: has(x.link), description: text.length > 40, organization: true },
    schemaMissing: x.missing,
    linked: r.jobId === undefined ? undefined : !!r.jobId,
    updatedAt: r.createdAt,
    createdAt: r.createdAt,
    vars: { organization: r.department.name, year: yearOf(r.title, r.createdAt), lastDate: x.date ? formatDate(x.date) : null },
  }
}

export function loadBases(type: SeoEntityType, opts: LoadOptions) {
  return LOADERS[type](opts)
}

/** One page by id (override editor, AI rewrite). */
export async function loadOne(type: SeoEntityType, id: string, templates: SeoTemplates, override?: Override): Promise<SeoDoc | null> {
  for await (const batch of LOADERS[type]({ ids: [id], limit: 1 })) {
    if (batch[0]) return buildDoc(batch[0], override, templates)
  }
  return null
}

export const MODEL = {
  JOB: "job",
  PRIVATE_JOB: "privateJob",
  RESULT: "result",
  ADMIT_CARD: "admitCard",
  ANSWER_KEY: "answerKey",
  ADMISSION: "admission",
  SYLLABUS: "syllabus",
  BLOG: "blogPost",
} as const satisfies Record<SeoEntityType, string>
