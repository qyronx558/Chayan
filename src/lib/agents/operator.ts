import { Prisma, type AgentActionKind } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { postTable, type PostEntity, type PostRow } from "./entities"

/** The only code through which agents change posts. Every change keeps a copy that undo can bring back. */

export interface AgentRun {
  runId: string
  agent: string
}

export interface PostRef {
  entity: PostEntity
  id: string
}

export interface PostChange {
  entity: PostEntity
  id: string
  slug: string
  kind: AgentActionKind
}

type Tx = Prisma.TransactionClient

export async function recordCreated(run: AgentRun, { entity, id }: PostRef, slug: string, reason: string): Promise<void> {
  await prisma.agentAction.create({ data: { ...run, kind: "CREATE", entity, entityId: id, slug, reason } })
}

export async function updatePost(run: AgentRun, ref: PostRef, changes: Record<string, unknown>, reason: string): Promise<PostChange> {
  return applyUpdate(run, ref, "UPDATE", changes, reason)
}

export async function unpublishPost(run: AgentRun, ref: PostRef, reason: string): Promise<PostChange> {
  return applyUpdate(run, ref, "UNPUBLISH", { moderation: "REJECTED", reviewNote: reason.slice(0, 500) }, reason)
}

/** Deletes a post nobody depends on; any other post is only unpublished. */
export async function deletePost(run: AgentRun, ref: PostRef, reason: string): Promise<PostChange> {
  return prisma.$transaction(async (tx) => {
    if (await hasDependents(tx, ref)) return changeInside(tx, run, ref, "UNPUBLISH", { moderation: "REJECTED", reviewNote: reason.slice(0, 500) }, reason)
    const before = await existingPost(tx, ref)
    await logAction(tx, run, ref, "DELETE", before.slug, reason, { before })
    if (ref.entity === "Job") await tx.jobView.deleteMany({ where: { jobId: ref.id } })
    await postTable(tx, ref.entity).delete({ where: { id: ref.id } })
    return { ...ref, slug: before.slug, kind: "DELETE" }
  })
}

function applyUpdate(run: AgentRun, ref: PostRef, kind: AgentActionKind, changes: Record<string, unknown>, reason: string): Promise<PostChange> {
  return prisma.$transaction((tx) => changeInside(tx, run, ref, kind, changes, reason))
}

async function changeInside(tx: Tx, run: AgentRun, ref: PostRef, kind: AgentActionKind, changes: Record<string, unknown>, reason: string): Promise<PostChange> {
  const before = await existingPost(tx, ref)
  await logAction(tx, run, ref, kind, before.slug, reason, { before, after: changes })
  await postTable(tx, ref.entity).update({ where: { id: ref.id }, data: toColumns(changes) })
  return { ...ref, slug: before.slug, kind }
}

async function existingPost(tx: Tx, { entity, id }: PostRef): Promise<PostRow> {
  const row = await postTable(tx, entity).findUnique({ where: { id } })
  if (!row) throw new Error(`Could not change ${entity} ${id}: it no longer exists`)
  return row
}

async function logAction(
  tx: Tx,
  run: AgentRun,
  { entity, id }: PostRef,
  kind: AgentActionKind,
  slug: string,
  reason: string,
  copies: { before: PostRow; after?: Record<string, unknown> },
): Promise<void> {
  const { before, after } = copies
  await tx.agentAction.create({
    data: { ...run, kind, entity, entityId: id, slug, reason, before: toJson(before), ...(after ? { after: toJson(after) } : {}) },
  })
}

const toJson = (value: object) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue

const JSON_COLUMNS = new Set(["importantDates", "officialLinks", "vacancyDetails"])

/** Prisma needs an explicit marker to write NULL into a JSON column. */
function toColumns(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === null && JSON_COLUMNS.has(key) ? Prisma.DbNull : value]))
}

const THREAD_TYPE: Record<PostEntity, string> = {
  Job: "JOB",
  PrivateJob: "PRIVATE_JOB",
  Result: "RESULT",
  AdmitCard: "ADMIT_CARD",
  AnswerKey: "ANSWER_KEY",
  Admission: "ADMISSION",
  Syllabus: "SYLLABUS",
  BlogPost: "BLOG",
}

async function hasDependents(tx: Tx, { entity, id }: PostRef): Promise<boolean> {
  const comments = await tx.discussionThread.count({ where: { postType: THREAD_TYPE[entity] as never, postId: id, commentCount: { gt: 0 } } })
  if (comments > 0) return true
  if (entity === "Job") return jobHasDependents(tx, id)
  if (entity === "PrivateJob") return privateJobHasDependents(tx, id)
  const bookmarkColumn = BOOKMARK_COLUMN[entity]
  return bookmarkColumn !== undefined && (await tx.bookmark.count({ where: { [bookmarkColumn]: id } })) > 0
}

const BOOKMARK_COLUMN: Partial<Record<PostEntity, string>> = { Result: "resultId", AdmitCard: "admitCardId", Syllabus: "syllabusId" }

async function jobHasDependents(tx: Tx, jobId: string): Promise<boolean> {
  const where = { jobId }
  const counts = await Promise.all([
    tx.application.count({ where }), tx.bookmark.count({ where }), tx.result.count({ where }), tx.admitCard.count({ where }), tx.answerKey.count({ where }), tx.syllabus.count({ where }),
  ])
  return counts.some((count) => count > 0)
}

async function privateJobHasDependents(tx: Tx, privateJobId: string): Promise<boolean> {
  const counts = await Promise.all([
    tx.bookmark.count({ where: { privateJobId } }),
    tx.coinLedger.count({ where: { jobId: privateJobId } }),
    tx.rewardEnrollment.count({ where: { rewardedJobId: privateJobId } }),
    tx.privateJob.count({ where: { id: privateJobId, applications: { some: {} } } }),
  ])
  return counts.some((count) => count > 0)
}

/** Brings back every change of one run, newest first. */
export async function undoRun(runId: string, agent = "undo"): Promise<PostChange[]> {
  const actions = await prisma.agentAction.findMany({ where: { runId, undoneAt: null, kind: { not: "RESTORE" } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true } })
  const changes: PostChange[] = []
  for (const { id } of actions) changes.push(await undoAction(id, agent))
  return changes
}

export async function undoAction(actionId: string, agent = "undo"): Promise<PostChange> {
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.agentAction.updateMany({ where: { id: actionId, undoneAt: null }, data: { undoneAt: new Date() } })
    if (claimed.count === 0) throw new Error(`Could not undo ${actionId}: it does not exist or was already undone`)
    const action = await tx.agentAction.findUniqueOrThrow({ where: { id: actionId } })
    const entity = action.entity as PostEntity
    const slug = action.slug ?? ""
    await restore(tx, entity, action)
    await tx.agentAction.create({ data: { runId: `undo:${action.runId}`, agent, kind: "RESTORE", entity, entityId: action.entityId, slug, reason: `Undid: ${action.reason}` } })
    return { entity, id: action.entityId, slug, kind: "RESTORE" }
  })
}

async function restore(tx: Tx, entity: PostEntity, action: { kind: AgentActionKind; entityId: string; before: Prisma.JsonValue; after: Prisma.JsonValue }): Promise<void> {
  const table = postTable(tx, entity)
  const where = { id: action.entityId }
  if (action.kind === "CREATE") {
    await table.update({ where, data: { moderation: "REJECTED", reviewNote: "Undone" } })
    return
  }
  const before = action.before as Record<string, unknown>
  if (action.kind === "DELETE") {
    await table.create({ data: toColumns(before) })
    return
  }
  const changedKeys = Object.keys(action.after as object)
  await table.update({ where, data: toColumns(Object.fromEntries(changedKeys.map((key) => [key, before[key]]))) })
}

export const ACTION_RETENTION_DAYS = 90

export async function deleteOldActions(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - ACTION_RETENTION_DAYS * 86_400_000)
  const { count } = await prisma.agentAction.deleteMany({ where: { createdAt: { lt: cutoff } } })
  return count
}
