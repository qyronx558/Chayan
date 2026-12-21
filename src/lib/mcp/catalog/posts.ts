import { z } from "zod"
import * as admissionById from "@/app/api/admissions/[id]/route"
import * as admissions from "@/app/api/admissions/route"
import * as admitCardById from "@/app/api/admit-cards/[id]/route"
import * as admitCards from "@/app/api/admit-cards/route"
import * as answerKeyById from "@/app/api/answer-keys/[id]/route"
import * as answerKeys from "@/app/api/answer-keys/route"
import * as blogPostById from "@/app/api/blog/[slug]/route"
import * as blog from "@/app/api/blog/route"
import * as jobById from "@/app/api/jobs/[id]/route"
import * as jobs from "@/app/api/jobs/route"
import * as privateJobById from "@/app/api/private-jobs/[id]/route"
import * as privateJobs from "@/app/api/private-jobs/route"
import * as resultById from "@/app/api/results/[id]/route"
import * as results from "@/app/api/results/route"
import * as syllabusById from "@/app/api/syllabus/[id]/route"
import * as syllabus from "@/app/api/syllabus/route"
import * as bulk from "@/app/api/admin/bulk/route"
import * as review from "@/app/api/admin/review/route"
import { LIST_TABS } from "@/lib/admin/access"
import { REVIEWABLE_META, type ReviewableEntity } from "@/lib/moderation"
import { prisma } from "@/lib/prisma"
import {
  admissionSchema,
  admitCardSchema,
  answerKeySchema,
  blogPostSchema,
  jobSchema,
  privateJobSchema,
  resultSchema,
  syllabusSchema,
} from "@/lib/validations"
import { runAsConnector } from "../run-as"
import {
  callRoute,
  CHANGE_RESULT,
  changesOf,
  defined,
  defineOperation,
  found,
  idInput,
  pageLimit,
  pageNumber,
  recordId,
  refused,
  type Operation,
  type RouteHandler,
  type Row,
} from "../operation"
import { fields, isPersonalField, type Shape } from "../projection"

interface PostModule {
  area: string
  entity: ReviewableEntity
  label: string
  schema: z.ZodObject
  list: RouteHandler
  create: RouteHandler
  update: RouteHandler
  remove: RouteHandler
  /** The route parameter that carries the id. */
  idParam?: string
  /** Turns a stored row back into what the edit form would send. */
  toForm?: (row: Row, changes: Row) => Row
}

const MODULES: PostModule[] = [
  { area: "gov_jobs", entity: "Job", label: "government job", schema: jobSchema, list: jobs.GET, create: jobs.POST, update: jobById.PUT, remove: jobById.DELETE },
  { area: "private_jobs", entity: "PrivateJob", label: "private job", schema: privateJobSchema, list: privateJobs.GET, create: privateJobs.POST, update: privateJobById.PUT, remove: privateJobById.DELETE, toForm: privateJobForm },
  { area: "results", entity: "Result", label: "result", schema: resultSchema, list: results.GET, create: results.POST, update: resultById.PUT, remove: resultById.DELETE },
  { area: "admit_cards", entity: "AdmitCard", label: "admit card", schema: admitCardSchema, list: admitCards.GET, create: admitCards.POST, update: admitCardById.PUT, remove: admitCardById.DELETE },
  { area: "answer_keys", entity: "AnswerKey", label: "answer key", schema: answerKeySchema, list: answerKeys.GET, create: answerKeys.POST, update: answerKeyById.PUT, remove: answerKeyById.DELETE },
  { area: "admissions", entity: "Admission", label: "admission", schema: admissionSchema, list: admissions.GET, create: admissions.POST, update: admissionById.PUT, remove: admissionById.DELETE },
  { area: "syllabus", entity: "Syllabus", label: "syllabus", schema: syllabusSchema, list: syllabus.GET, create: syllabus.POST, update: syllabusById.PUT, remove: syllabusById.DELETE },
  { area: "blog", entity: "Blog", label: "blog post", schema: blogPostSchema, list: blog.GET, create: blog.POST, update: blogPostById.PUT, remove: blogPostById.DELETE, idParam: "slug" },
]

/** Salaries are stored in rupees next to the published amount; the form edits the published one. */
function privateJobForm(row: Row, changes: Row): Row {
  const published = row.salaryCurrency ? { salaryMin: row.salaryLocalMin, salaryMax: row.salaryLocalMax } : {}
  const company = changes.companyName ? { companyId: undefined } : {}
  return { ...row, ...published, ...company }
}

const LISTED: Shape = {
  ...fields("id", "title", "slug", "status", "moderation", "published", "reviewNote", "location", "lastDate", "resultDate", "examDate", "views", "createdAt", "updatedAt"),
  company: fields("id", "name"),
  department: fields("id", "name"),
}

const PAGE = fields("page", "limit", "total", "totalPages")

const BULK_LIMIT = 50
const BULK_DELETE_LIMIT = 15

const listInput = z.strictObject({
  page: pageNumber,
  limit: pageLimit,
  search: z.string().max(200).optional(),
  tab: z.enum(LIST_TABS.map((tab) => tab.key)).default("all").describe("needs = waiting for review"),
})

const reviewInput = z.strictObject({
  id: recordId,
  decision: z.enum(["APPROVE", "REJECT"]),
  note: z.string().max(2000).optional().describe("Required when rejecting"),
})

const bulkInput = z.strictObject({
  ids: z.array(recordId).min(1).max(BULK_LIMIT),
  action: z.enum(["publish", "expire", "upcoming", "approve", "reject", "submit"]).describe("publish, expire and upcoming set the status; submit sends back to review"),
  note: z.string().max(2000).optional().describe("Required when rejecting"),
})

const bulkDeleteInput = z.strictObject({ ids: z.array(recordId).min(1).max(BULK_DELETE_LIMIT) })

type RowReader = { findUnique: (query: { where: { id: string } }) => Promise<Row | null> }

const findPost = (entity: ReviewableEntity, id: string) =>
  (prisma as unknown as Record<string, RowReader>)[REVIEWABLE_META[entity].delegate].findUnique({ where: { id } })

function readOperations({ area, entity, label, schema, list }: PostModule): Operation[] {
  const visible = Object.keys(schema.shape).filter((field) => !isPersonalField(field))
  return [
    defineOperation({
      name: `${area}.list`,
      kind: "read",
      description: `List ${label} posts with their review state, plus counts per tab.`,
      input: listInput,
      output: { data: LISTED, pagination: PAGE, counts: true },
      run: (input) => callRoute(list, { query: { ...input, scope: "all", includeCounts: 1 } }),
    }),
    defineOperation({
      name: `${area}.get`,
      kind: "read",
      description: `Read one ${label} post in full.`,
      input: idInput,
      output: { data: fields("id", "moderation", "reviewNote", "createdAt", "updatedAt", "salaryLocalMin", "salaryLocalMax", "views", ...visible) },
      run: async ({ id }) => {
        const row = await findPost(entity, id)
        return row ? found(row) : refused("Not found", 404)
      },
    }),
  ]
}

function editOperations({ area, entity, label, schema, create, update, idParam = "id", toForm = (row) => row }: PostModule): Operation[] {
  return [
    defineOperation({
      name: `${area}.create`,
      kind: "write",
      description: `Add a ${label} post. By default it waits for review. With publish=true it goes live at once AND notifies every subscriber, so set that only when the person asked for it.`,
      input: z.strictObject({ data: schema, publish: z.boolean().default(false) }),
      output: CHANGE_RESULT,
      run: ({ data, publish }, session) => {
        const author = publish ? session : { ...session, user: { ...session.user, role: "ADMIN" as const } }
        return runAsConnector(author, () => callRoute(create, { method: "POST", body: data }))
      },
    }),
    defineOperation({
      name: `${area}.update`,
      kind: "write",
      description: `Change fields of a ${label} post. Fields that are not named keep their value. A live post changes on the site at once.`,
      input: z.strictObject({ id: recordId, changes: changesOf(schema.shape) }),
      output: CHANGE_RESULT,
      run: async ({ id, changes }) => {
        const row = await findPost(entity, id)
        if (!row) return refused("Not found", 404)
        const current = toForm(row, changes)
        const editable = Object.fromEntries(Object.keys(schema.shape).map((field) => [field, current[field]]))
        return callRoute(update, { method: "PUT", params: { [idParam]: id }, body: { ...editable, ...defined(changes) } })
      },
    }),
  ]
}

function reviewOperations({ area, entity, label }: PostModule): Operation[] {
  return [
    defineOperation({
      name: `${area}.review`,
      kind: "write",
      description: `Approve (goes live) or reject one ${label} post.`,
      input: reviewInput,
      output: CHANGE_RESULT,
      run: ({ id, decision, note }) => callRoute(review.POST, { method: "POST", body: { entity, id, action: decision, note } }),
    }),
    defineOperation({
      name: `${area}.bulk_update`,
      kind: "write",
      description: `Set the status or review state of up to ${BULK_LIMIT} ${label} posts.`,
      input: bulkInput,
      output: { ...fields("success", "error"), data: fields("updated") },
      run: ({ ids, action, note }) => callRoute(bulk.POST, { method: "POST", body: { module: entity, ids, action, note } }),
    }),
  ]
}

function deleteOperations({ area, entity, label, remove, idParam = "id" }: PostModule): Operation[] {
  return [
    defineOperation({
      name: `${area}.delete`,
      kind: "delete",
      description: `Delete one ${label} post for good.`,
      input: idInput,
      output: CHANGE_RESULT,
      run: ({ id }) => callRoute(remove, { method: "DELETE", params: { [idParam]: id } }),
    }),
    defineOperation({
      name: `${area}.bulk_delete`,
      kind: "delete",
      description: `Delete up to ${BULK_DELETE_LIMIT} ${label} posts for good.`,
      input: bulkDeleteInput,
      output: { ...fields("success", "error"), data: fields("deleted") },
      run: ({ ids }) => callRoute(bulk.POST, { method: "POST", body: { module: entity, ids, action: "delete" } }),
    }),
  ]
}

export const postOperations: Operation[] = MODULES.flatMap((module) => [
  ...readOperations(module),
  ...editOperations(module),
  ...reviewOperations(module),
  ...deleteOperations(module),
])
