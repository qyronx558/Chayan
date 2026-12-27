import { Prisma } from "@prisma/client"
import { INGEST_BOT_EMAIL } from "@/lib/ingest/service"
import { prisma } from "@/lib/prisma"
import type { PostEntity } from "./entities"

export interface LivePost {
  entity: PostEntity
  id: string
  section: string
  title: string
  overview: string
}

const SECTIONS: { entity: PostEntity; section: string; overview: string; onlyIf: string }[] = [
  { entity: "Job", section: "Open government jobs", overview: "summary", onlyIf: `AND post."status" <> 'EXPIRED'` },
  { entity: "Result", section: "Results", overview: "description", onlyIf: "" },
  { entity: "AdmitCard", section: "Admit cards", overview: "description", onlyIf: "" },
  { entity: "Admission", section: "Admissions", overview: "description", onlyIf: "" },
]

/** Bot posts no janitor has judged yet, newest first. Table and column names come only from SECTIONS. */
export async function postsToJudge(limit: number): Promise<LivePost[]> {
  const posts: LivePost[] = []
  for (const { entity, section, overview, onlyIf } of SECTIONS) {
    const rows = await prisma.$queryRaw<{ id: string; title: string; overview: string | null }[]>`
      SELECT post."id", post."title", left(post.${Prisma.raw(`"${overview}"`)}, 500) AS "overview"
      FROM ${Prisma.raw(`"${entity}"`)} post
      JOIN "User" bot ON bot."id" = post."createdById" AND bot."email" = ${INGEST_BOT_EMAIL}
      WHERE post."moderation" = 'APPROVED' ${Prisma.raw(onlyIf)}
        AND NOT EXISTS (SELECT 1 FROM "Log" checked WHERE checked."entityId" = post."id" AND checked."action" = 'AGENT_CHECKED')
      ORDER BY post."createdAt" DESC
      LIMIT ${limit - posts.length}`
    posts.push(...rows.map((row) => ({ entity, section, id: row.id, title: row.title, overview: row.overview ?? "" })))
    if (posts.length >= limit) break
  }
  return posts
}

export async function markJudged(posts: LivePost[]): Promise<void> {
  await prisma.log.createMany({ data: posts.map((post) => ({ action: "AGENT_CHECKED", entity: post.entity, entityId: post.id })) })
}
