import { cache } from "react"
import { KEYSET_ORDER } from "@/lib/keyset"
import { prisma } from "@/lib/prisma"
import { INDEXABLE_PRIVATE_JOB_WHERE } from "@/lib/private-jobs/indexing"
import type { ListingKind } from "./initial"

export const ARCHIVE_PAGE_SIZE = 50

/** Names and addresses of each public list. */
export const LISTINGS: Record<ListingKind, { label: string; detailPrefix: string }> = {
  jobs: { label: "Government jobs", detailPrefix: "/apply" },
  "private-jobs": { label: "Private jobs", detailPrefix: "/private-jobs" },
  results: { label: "Results", detailPrefix: "/result" },
  "admit-cards": { label: "Admit cards", detailPrefix: "/admit-card" },
  "answer-keys": { label: "Answer keys", detailPrefix: "/answer-key" },
  admissions: { label: "Admissions", detailPrefix: "/admission" },
  syllabus: { label: "Syllabus", detailPrefix: "/syllabus" },
}

export function isListingKind(value: string): value is ListingKind {
  return Object.hasOwn(LISTINGS, value)
}

export function archivePath(kind: ListingKind, page: number): string {
  return `/all/${kind}/${page}`
}

export interface ArchiveRow {
  slug: string
  title: string
  organisation: string
}

const APPROVED = { moderation: "APPROVED" } as const
const ROWS: Record<ListingKind, (skip: number) => Promise<ArchiveRow[]>> = {
  jobs: async (skip) => (await prisma.job.findMany(documentQuery(skip))).map(fromDocument),
  "private-jobs": async (skip) => {
    const rows = await prisma.privateJob.findMany({
      where: INDEXABLE_PRIVATE_JOB_WHERE,
      select: { slug: true, title: true, company: { select: { name: true } } },
      orderBy: KEYSET_ORDER,
      take: ARCHIVE_PAGE_SIZE,
      skip,
    })
    return rows.map(({ slug, title, company }) => ({ slug, title, organisation: company.name }))
  },
  results: async (skip) => (await prisma.result.findMany(documentQuery(skip))).map(fromDocument),
  "admit-cards": async (skip) => (await prisma.admitCard.findMany(documentQuery(skip))).map(fromDocument),
  "answer-keys": async (skip) => (await prisma.answerKey.findMany(documentQuery(skip))).map(fromDocument),
  admissions: async (skip) => (await prisma.admission.findMany(documentQuery(skip))).map(fromDocument),
  syllabus: async (skip) => (await prisma.syllabus.findMany(documentQuery(skip))).map(fromDocument),
}

const COUNTS: Record<ListingKind, () => Promise<number>> = {
  jobs: () => prisma.job.count({ where: APPROVED }),
  "private-jobs": () => prisma.privateJob.count({ where: INDEXABLE_PRIVATE_JOB_WHERE }),
  results: () => prisma.result.count({ where: APPROVED }),
  "admit-cards": () => prisma.admitCard.count({ where: APPROVED }),
  "answer-keys": () => prisma.answerKey.count({ where: APPROVED }),
  admissions: () => prisma.admission.count({ where: APPROVED }),
  syllabus: () => prisma.syllabus.count({ where: APPROVED }),
}

function documentQuery(skip: number) {
  return {
    where: APPROVED,
    select: { slug: true, title: true, department: { select: { name: true } } },
    orderBy: KEYSET_ORDER,
    take: ARCHIVE_PAGE_SIZE,
    skip,
  }
}

function fromDocument(row: { slug: string; title: string; department: { name: string } }): ArchiveRow {
  return { slug: row.slug, title: row.title, organisation: row.department.name }
}

export const loadArchivePage = cache(async (kind: ListingKind, page: number) => {
  const [rows, total] = await Promise.all([ROWS[kind]((page - 1) * ARCHIVE_PAGE_SIZE), COUNTS[kind]()])
  return { rows, total, totalPages: Math.ceil(total / ARCHIVE_PAGE_SIZE) }
})

/** Every archive page that has posts, for the sitemap. */
export async function archivePaths(): Promise<string[]> {
  const kinds = Object.keys(LISTINGS) as ListingKind[]
  const totals = await Promise.all(kinds.map((kind) => COUNTS[kind]()))
  return kinds.flatMap((kind, i) => Array.from({ length: Math.ceil(totals[i] / ARCHIVE_PAGE_SIZE) }, (_, index) => archivePath(kind, index + 1)))
}
