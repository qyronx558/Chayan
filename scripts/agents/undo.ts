/**
 * Brings back what agents changed.
 *
 *   npx tsx scripts/agents/undo.ts --list                 the last 20 runs
 *   npx tsx scripts/agents/undo.ts --run=<run id>         everything one run did
 *   npx tsx scripts/agents/undo.ts --action=<action id>   one change
 */
import "../ingest/env"
import { undoAction, undoRun, type PostChange } from "../../src/lib/agents/operator"
import { prisma } from "../../src/lib/prisma"
import { revalidateSite, revalidationsFor } from "../ingest/site"

const option = (name: string) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3)

async function listRuns(): Promise<void> {
  const runs = await prisma.agentAction.groupBy({ by: ["runId", "agent", "kind"], where: { undoneAt: null }, _count: { _all: true }, _max: { createdAt: true }, orderBy: { _max: { createdAt: "desc" } }, take: 20 })
  for (const run of runs) console.log(`${run._max.createdAt?.toISOString()}  ${run.runId}  ${run.agent}  ${run.kind}  ${run._count._all}`)
}

async function undo(): Promise<PostChange[]> {
  const runId = option("run")
  const actionId = option("action")
  if (runId) return undoRun(runId)
  if (actionId) return [await undoAction(actionId)]
  await listRuns()
  return []
}

undo()
  .then(async (changes) => {
    for (const change of changes) console.log(`restored ${change.entity} ${change.slug || change.id}`)
    await revalidateSite(revalidationsFor(changes), (message) => console.log(message))
  })
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
