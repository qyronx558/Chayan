/**
 * Weekly search for official notice boards that are not watched yet. A board is added only when
 * our own reader finds relevant notices on it.
 *
 *   npx tsx scripts/agents/scout.ts [--dry-run]
 */
import "../ingest/env"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { parseListing } from "../../src/lib/ingest/adapters"
import { triageNotice } from "../../src/lib/ingest/classify"
import { customSourceId, customSourceSchema } from "../../src/lib/ingest/control"
import { isStaleListing, todayIST } from "../../src/lib/ingest/normalize"
import { prisma } from "../../src/lib/prisma"
import { politeGet } from "../ingest/http"
import { loadSources } from "../ingest/sources"
import { askAgent } from "./claude"
import { isStartedDirectly, runStandalone } from "./standalone"
import type { ShiftTask } from "./task"

const FOCUS = [
  "state public service commissions and staff selection boards", "state police and fire service recruitment boards", "state education boards (results)", "state health departments and medical recruitment boards",
  "state high courts and district courts", "central ministries and autonomous bodies", "public sector companies and banks", "central universities and institutes of national importance", "state universities", "teacher eligibility tests and teacher recruitment boards",
]
const WEEK_MS = 7 * 86_400_000
const MIN_RELEVANT = 2
const boardsSchema = z.object({ boards: z.array(z.object({ name: z.string().min(3).max(120), url: z.url({ protocol: /^https?$/ }), state: z.string().max(100).nullable() })).max(10) })
type Board = z.infer<typeof boardsSchema>["boards"][number]

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "")

function toSource({ name, url, state }: Board) {
  return customSourceSchema.safeParse({ name, url, level: state ? "STATE" : "CENTRAL", ...(state ? { state } : {}), adapter: "html-links", include: "[.]pdf" })
}

async function countRelevant(source: z.output<typeof customSourceSchema>, today: string): Promise<number> {
  const page = await politeGet(source.url)
  if (page.status >= 400) return 0
  const { items } = parseListing({ ...source, id: "candidate" }, page.body.toString("utf8"), page.url)
  return items.filter((item) => !isStaleListing(item, today) && triageNotice(item.title, item.description).relevant).length
}

export function scoutTask(): ShiftTask {
  const watched = new Set(loadSources().map((source) => hostOf(source.url)))
  const found: { id: string; def: Prisma.InputJsonValue }[] = []

  const read = async () => {
    const custom = await prisma.ingestSource.findMany({ select: { def: true } })
    for (const { def } of custom) {
      const url = (def as { url?: string } | null)?.url
      if (url) watched.add(hostOf(url))
    }
  }

  const work = async () => {
    const focus = FOCUS[Math.floor(Date.now() / WEEK_MS) % FOCUS.length]
    const known = [...watched].filter((host) => !/^[a-z]+\.nic\.in$/.test(host)).join(", ")
    const { boards } = await askAgent({ agent: "source-scout", prompt: `FOCUS THIS WEEK: ${focus}\n\nALREADY WATCHED, do not suggest: ${known}`, schema: boardsSchema })
    for (const board of boards) {
      const source = toSource(board)
      if (!source.success || watched.has(hostOf(board.url))) continue
      const relevant = await countRelevant(source.data, todayIST()).catch(() => 0)
      console.log(`${relevant >= MIN_RELEVANT ? "add " : "skip"} ${board.name} ${board.url} (${relevant} current notices)`)
      if (relevant >= MIN_RELEVANT) found.push({ id: customSourceId(board.name), def: source.data as unknown as Prisma.InputJsonValue })
    }
  }

  const write = async () => {
    await prisma.ingestSource.createMany({ data: found.map((source) => ({ ...source, custom: true, enabled: true })), skipDuplicates: true })
    return []
  }

  return { name: "new sources", read, work, write, hasResults: () => found.length > 0 }
}

if (isStartedDirectly(import.meta.url)) void runStandalone(scoutTask())
