import Link from "next/link"
import { cleanTitle } from "@/lib/card-helpers"
import { logAndReturn } from "@/lib/log-fallback"
import { prisma } from "@/lib/prisma"

const MAX_KEYWORDS = 4
const MAX_JOBS = 3

const JOB_FIELDS = { id: true, title: true, slug: true, department: { select: { name: true } } } as const

function openJobsAbout(keywords: string[]) {
  return prisma.job.findMany({
    where: {
      status: "ACTIVE",
      moderation: "APPROVED",
      OR: keywords.flatMap((keyword) => [
        { title: { contains: keyword, mode: "insensitive" as const } },
        { education: { contains: keyword, mode: "insensitive" as const } },
      ]),
    },
    take: MAX_JOBS,
    orderBy: { createdAt: "desc" },
    select: JOB_FIELDS,
  })
}

/** Open jobs that match the article's tags. Shows nothing when none do. */
export async function RelatedJobs({ tags }: { tags: string[] }) {
  const keywords = tags.slice(0, MAX_KEYWORDS)
  if (keywords.length === 0) return null
  const jobs = await openJobsAbout(keywords).catch(logAndReturn("related-jobs", []))
  if (jobs.length === 0) return null
  return (
    <section className="qx-section print:hidden">
      <div className="qx-opens qx-section-head">
        <h2>Open jobs on this topic</h2>
      </div>
      <ul className="qx-thirds">
        {jobs.map(({ id, slug, title, department }) => (
          <li key={id} className="qx-story qx-story-line">
            <h3>
              <Link prefetch={false} href={`/apply/${slug}`}>
                {cleanTitle(title)}
              </Link>
            </h3>
            {department && <p className="qx-label">{department.name}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
