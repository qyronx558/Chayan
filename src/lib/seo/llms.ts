import { prisma } from "@/lib/prisma"
import { formatDate } from "@/lib/utils"
import { isThinJob } from "@/lib/ingest/quality"
import { SITE_NAME } from "./entities"
import { siteBase } from "./indexnow"
import { getSeoSettingsSafe } from "./settings"

/**
 * /llms.txt and /llms-full.txt (https://llmstxt.org): a plain-markdown map of the
 * site for AI assistants. Built from live content; the routes cache it for 6 hours.
 */

export const DEFAULT_LLMS_INTRO = `${SITE_NAME} publishes verified Indian government job notifications, private jobs, results, admit cards, answer keys, admissions and syllabus, each linked to the official source. Dates, fees, vacancies and eligibility are taken from the official notification.`

const SECTIONS: [string, string, string][] = [
  ["Government jobs", "/jobs", "Latest central and state government recruitment with last dates and eligibility"],
  ["Jobs by state", "/jobs/states", "Government jobs for every Indian state and district"],
  ["Private jobs", "/private-jobs", "Verified private sector openings from company career pages"],
  ["Results", "/results", "Exam results with direct download links"],
  ["Admit cards", "/admit-cards", "Hall tickets with exam dates"],
  ["Answer keys", "/answer-keys", "Official answer keys and objection windows"],
  ["Admissions", "/admissions", "University and course admissions"],
  ["Syllabus", "/syllabus", "Exam syllabus and patterns"],
  ["Exam calendar", "/exam-calendar", "Upcoming exam dates"],
  ["Tools", "/tools", "Age calculator, salary calculator, photo resizer, eligibility checker"],
  ["Editorial policy", "/editorial-policy", "How content is sourced and verified"],
]

function clean(s: string | null | undefined, max = 180): string {
  const t = (s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

export async function buildLlmsTxt(full = false): Promise<string> {
  const settings = await getSeoSettingsSafe()
  const base = siteBase()
  const take = full ? 150 : 25
  const today = new Date(new Date().toDateString())
  const lines: string[] = [`# ${SITE_NAME}`, "", `> ${clean(settings.llmsIntro || DEFAULT_LLMS_INTRO, 600)}`, ""]

  lines.push("## Sections", "")
  for (const [name, path, desc] of SECTIONS) lines.push(`- [${name}](${base}${path}): ${desc}`)
  lines.push("")

  if (!settings.llmsAuto) {
    lines.push(`- [Sitemap](${base}/sitemap.xml)`)
    return lines.join("\n")
  }

  try {
    const overrides = full
      ? new Map(
          (await prisma.seoPage.findMany({ where: { tldr: { not: null }, live: true }, select: { path: true, tldr: true }, take: 2000 })).map((r) => [r.path, r.tldr ?? ""])
        )
      : new Map<string, string>()
    const noindex = new Set((await prisma.seoPage.findMany({ where: { noindex: true }, select: { path: true } })).map((r) => r.path))
    const line = (title: string, path: string, desc: string) => (noindex.has(path) ? null : `- [${clean(title, 140)}](${base}${path}): ${clean(overrides.get(path) || desc, full ? 400 : 160)}`)

    const [jobs, results, admits, keys, blogs] = await Promise.all([
      prisma.job.findMany({
        where: { moderation: "APPROVED", status: "ACTIVE", OR: [{ lastDate: null }, { lastDate: { gte: today } }] },
        orderBy: { createdAt: "desc" },
        take,
        select: {
          slug: true, title: true, summary: true, totalVacancies: true, lastDate: true, education: true, ageLimit: true, applicationFee: true,
          selectionProcess: true, salary: true, howToApply: true, importantDates: true, department: { select: { name: true } },
        },
      }),
      prisma.result.findMany({ where: { moderation: "APPROVED" }, orderBy: { createdAt: "desc" }, take, select: { slug: true, title: true, resultDate: true, department: { select: { name: true } } } }),
      prisma.admitCard.findMany({ where: { moderation: "APPROVED" }, orderBy: { createdAt: "desc" }, take, select: { slug: true, title: true, examDate: true, department: { select: { name: true } } } }),
      prisma.answerKey.findMany({ where: { moderation: "APPROVED" }, orderBy: { createdAt: "desc" }, take: Math.round(take / 2), select: { slug: true, title: true, department: { select: { name: true } } } }),
      prisma.blogPost.findMany({ where: { published: true }, orderBy: { views: "desc" }, take: Math.round(take / 2), select: { slug: true, title: true, excerpt: true } }),
    ])

    const block = (title: string, items: (string | null)[]) => {
      const kept = items.filter((x): x is string => !!x)
      if (kept.length) lines.push(`## ${title}`, "", ...kept, "")
    }
    block(
      "Open government jobs",
      jobs.filter((j) => !isThinJob(j)).map((j) =>
        line(j.title, `/apply/${j.slug}`, [j.department.name, j.totalVacancies ? `${j.totalVacancies} posts` : "", j.lastDate ? `last date ${formatDate(j.lastDate)}` : "", j.summary ?? ""].filter(Boolean).join(" · "))
      )
    )
    block("Latest results", results.map((r) => line(r.title, `/result/${r.slug}`, [r.department.name, r.resultDate ? `declared ${formatDate(r.resultDate)}` : ""].filter(Boolean).join(" · "))))
    block("Latest admit cards", admits.map((r) => line(r.title, `/admit-card/${r.slug}`, [r.department.name, r.examDate ? `exam ${formatDate(r.examDate)}` : ""].filter(Boolean).join(" · "))))
    block("Answer keys", keys.map((r) => line(r.title, `/answer-key/${r.slug}`, r.department.name)))
    block("Guides", blogs.map((b) => line(b.title, `/blog/${b.slug}`, b.excerpt ?? "")))
  } catch (error) {
    console.error("[seo/llms] buildLlmsTxt failed:", error)
  }

  lines.push("## Optional", "", `- [Full index for AI assistants](${base}/llms-full.txt)`, `- [XML sitemap](${base}/sitemap.xml)`, `- [News sitemap](${base}/news-sitemap.xml)`, `- [RSS](${base}/rss)`)
  return lines.join("\n")
}
