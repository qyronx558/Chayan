import { z } from "zod"
import type { AskAgent } from "../agents/claude"
import { draftSchema, textOf, type Draft } from "./draft"
import type { NewsEvent } from "./editor"
import type { SourceText } from "./feeds"
import { problemsOf } from "./rules"

const verdictSchema = z.object({ passes: z.boolean(), problems: z.array(z.string().max(400)).max(12) })
const ATTEMPTS = 3
/** One check misses a detail now and then, and no person reads the story before it goes live. */
const CHECKS = 2

export type StoryOutcome = { draft: Draft; problems?: undefined } | { draft?: undefined; problems: string[] }

function describeSources(sources: SourceText[]): string {
  return sources
    .map(({ headline, text }, index) => `SOURCE ${index + 1}: ${headline.outlet.name}${headline.outlet.isOfficial ? " (official)" : ""}, ${headline.publishedAt.toISOString()}\n${headline.title}\n${text}`)
    .join("\n\n---\n\n")
}

/** The checking agent sees the article and the sources, and not who wrote it or what was wrong before. */
async function checkFacts(draft: Draft, sources: string, ask: AskAgent): Promise<string[]> {
  const { passes, problems } = await ask({ agent: "news-checker", prompt: `ARTICLE:\n${textOf(draft)}\n\n=====\n\n${sources}`, schema: verdictSchema })
  if (passes) return []
  return problems.length ? problems : ["The fact check failed without a reason"]
}

/** Checks that know nothing of each other. The story passes only when none of them finds a problem. */
async function checkFactsRepeatedly(draft: Draft, sources: string, ask: AskAgent): Promise<string[]> {
  return (await Promise.all(Array.from({ length: CHECKS }, () => checkFacts(draft, sources, ask)))).flat()
}

/** The writer corrects its own draft. A fresh one would bring fresh mistakes. */
function correctionsFor(draft: Draft, problems: string[]): string {
  return `\n\n=====\n\nYOUR LAST DRAFT:\n${JSON.stringify(draft)}\n\nIt has these problems. Correct them, and leave everything else as it is:\n- ${problems.join("\n- ")}`
}

/** One story that passed the rules and the fact check, or the reasons why there is none. */
export async function writeStory({ earlier }: NewsEvent, sources: SourceText[], { ask, now }: { ask: AskAgent; now: Date }): Promise<StoryOutcome> {
  const material = describeSources(sources)
  const older = earlier ? `\n\n=====\n\nOUR EARLIER ARTICLE, which you update:\n${earlier.title}\n${earlier.content}` : ""
  let problems: string[] = []
  let corrections = ""
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const draft = await ask({ agent: "news-writer", prompt: `TODAY: ${now.toISOString()}\n\n${material}${older}${corrections}`, schema: draftSchema })
    problems = problemsOf(draft, sources, now)
    if (problems.length === 0) problems = await checkFactsRepeatedly(draft, material, ask)
    if (problems.length === 0) return { draft }
    corrections = correctionsFor(draft, problems)
  }
  return { problems }
}
