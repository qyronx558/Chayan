import { z } from "zod"
import * as ads from "@/app/api/admin/ads/route"
import * as blogCategories from "@/app/api/blog-categories/route"
import * as blogTermById from "@/app/api/blog-terms/[id]/route"
import * as blogTerms from "@/app/api/blog-terms/route"
import * as categoryById from "@/app/api/categories/[id]/route"
import * as categories from "@/app/api/categories/route"
import * as departmentById from "@/app/api/departments/[id]/route"
import * as departments from "@/app/api/departments/route"
import * as districtById from "@/app/api/districts/[id]/route"
import * as featuredById from "@/app/api/featured/[id]/route"
import * as featured from "@/app/api/featured/route"
import * as notificationById from "@/app/api/notifications/[id]/route"
import * as notifications from "@/app/api/notifications/route"
import * as districts from "@/app/api/states/[slug]/districts/route"
import * as stateBySlug from "@/app/api/states/[slug]/route"
import * as states from "@/app/api/states/route"
import { OFF, type AdsSettings } from "@/lib/ads/settings"
import { readAdsSettings } from "@/lib/ads/store"
import { prisma } from "@/lib/prisma"
import { findTerm } from "@/lib/quickx/term-admin"
import { blogTermSchema, categorySchema, departmentSchema, districtSchema, featuredItemSchema, notificationSchema, stateSchema } from "@/lib/validations"
import {
  callRoute,
  CHANGE_RESULT,
  changesOf,
  defined,
  defineOperation,
  found,
  idInput,
  noInput,
  pageLimit,
  pageNumber,
  recordId,
  refused,
  type Operation,
  type RouteHandler,
  type Row,
} from "../operation"
import { fields, type Shape } from "../projection"

interface SimpleRecord {
  area: string
  label: string
  schema: z.ZodObject
  create: RouteHandler
  update: RouteHandler
  remove: RouteHandler
  idParam?: string
  createNote?: string
  find: (id: string) => Promise<Row | null>
}

const RECORDS: SimpleRecord[] = [
  { area: "categories", label: "category", schema: categorySchema, create: categories.POST, update: categoryById.PUT, remove: categoryById.DELETE, find: (id) => prisma.category.findUnique({ where: { id } }) },
  {
    area: "blog_terms",
    label: "blog link",
    schema: blogTermSchema,
    create: blogTerms.POST,
    update: blogTermById.PUT,
    remove: blogTermById.DELETE,
    createNote: " Every article then links its first mention of the term to the article or topic that explains it. Add one when a new article explains a term that other articles use.",
    find: findTerm,
  },
  { area: "departments", label: "department", schema: departmentSchema, create: departments.POST, update: departmentById.PUT, remove: departmentById.DELETE, find: (id) => prisma.department.findUnique({ where: { id } }) },
  { area: "states", label: "state", schema: stateSchema, create: states.POST, update: stateBySlug.PUT, remove: stateBySlug.DELETE, idParam: "slug", find: (id) => prisma.state.findUnique({ where: { id } }) },
  { area: "featured", label: "homepage slider item", schema: featuredItemSchema, create: featured.POST, update: featuredById.PUT, remove: featuredById.DELETE, find: (id) => prisma.featuredItem.findUnique({ where: { id } }) },
  {
    area: "notifications",
    label: "site notification",
    schema: notificationSchema,
    create: notifications.POST,
    update: notificationById.PUT,
    remove: notificationById.DELETE,
    createNote: " It is sent to every subscriber at once and cannot be called back.",
    find: (id) => prisma.notification.findUnique({ where: { id } }),
  },
]

function filledFields(row: Row, names: string[]): Row {
  return Object.fromEntries(names.filter((name) => row[name] !== null && row[name] !== undefined).map((name) => [name, row[name]]))
}

function recordOperations({ area, label, schema, create, update, remove, idParam = "id", createNote = "", find }: SimpleRecord): Operation[] {
  return [
    defineOperation({
      name: `${area}.create`,
      kind: "write",
      description: `Add a ${label}.${createNote}`,
      input: z.strictObject({ data: schema }),
      output: CHANGE_RESULT,
      run: ({ data }) => callRoute(create, { method: "POST", body: data }),
    }),
    defineOperation({
      name: `${area}.update`,
      kind: "write",
      description: `Change fields of a ${label}. Fields that are not named keep their value.`,
      input: z.strictObject({ id: recordId, changes: changesOf(schema.shape) }),
      output: CHANGE_RESULT,
      run: async ({ id, changes }) => {
        const row = await find(id)
        if (!row) return refused("Not found", 404)
        const current = filledFields(row, Object.keys(schema.shape))
        return callRoute(update, { method: "PUT", params: { [idParam]: id }, body: { ...current, ...defined(changes) } })
      },
    }),
    defineOperation({
      name: `${area}.delete`,
      kind: "delete",
      description: `Delete a ${label} for good.`,
      input: idInput,
      output: CHANGE_RESULT,
      run: ({ id }) => callRoute(remove, { method: "DELETE", params: { [idParam]: id } }),
    }),
  ]
}

const TAXONOMY: Shape = { data: fields("id", "name", "slug", "description", "type", "districtCount", "jobCount", "parentId", "path", "_count") }

const listOperations: Operation[] = [
  defineOperation({ name: "categories.list", kind: "read", description: "All post categories with their ids.", input: noInput, output: TAXONOMY, run: () => callRoute(categories.GET) }),
  defineOperation({ name: "departments.list", kind: "read", description: "All departments with their ids.", input: noInput, output: TAXONOMY, run: () => callRoute(departments.GET) }),
  defineOperation({ name: "blog.categories", kind: "read", description: "All blog topics and subtopics with their ids. A subtopic names its parent. Give a post the id of a subtopic when one fits.", input: noInput, output: TAXONOMY, run: () => callRoute(blogCategories.GET) }),
  defineOperation({
    name: "blog_terms.list",
    kind: "read",
    description: "The terms that blog articles link, with their meaning and target.",
    input: noInput,
    output: { data: fields("id", "term", "aliases", "meaning", "articleSlug", "topicId") },
    run: () => callRoute(blogTerms.GET),
  }),
  defineOperation({ name: "states.list", kind: "read", description: "All states with their ids and job counts.", input: noInput, output: TAXONOMY, run: () => callRoute(states.GET, { query: { all: 1 } }) }),
  defineOperation({
    name: "featured.list",
    kind: "read",
    description: "Every homepage slider item, including switched-off and past ones.",
    input: noInput,
    output: { data: fields("id", "sortOrder", ...Object.keys(featuredItemSchema.shape)) },
    run: async () => found(await prisma.featuredItem.findMany({ orderBy: [{ isPinned: "desc" }, { sortOrder: "asc" }], take: 100 })),
  }),
  defineOperation({
    name: "notifications.list",
    kind: "read",
    description: "Site notifications, newest first.",
    input: z.strictObject({ page: pageNumber, limit: pageLimit }),
    output: { data: fields("id", "title", "slug", "content", "type", "categoryId", "officialUrl", "isTrending", "createdAt"), pagination: true },
    run: (query) => callRoute(notifications.GET, { query }),
  }),
]

const districtOperations: Operation[] = [
  defineOperation({
    name: "districts.list",
    kind: "read",
    description: "Districts of one state with their job counts.",
    input: z.strictObject({ stateId: recordId }),
    output: { data: fields("id", "name", "slug", "jobCount") },
    run: ({ stateId }) => callRoute(districts.GET, { params: { slug: stateId }, query: { withJobCounts: 1 } }),
  }),
  defineOperation({
    name: "districts.create",
    kind: "write",
    description: "Add a district to a state.",
    input: z.strictObject({ stateId: recordId, data: districtSchema }),
    output: CHANGE_RESULT,
    run: ({ stateId, data }) => callRoute(districts.POST, { method: "POST", params: { slug: stateId }, body: data }),
  }),
  defineOperation({
    name: "districts.update",
    kind: "write",
    description: "Rename a district or change its slug.",
    input: z.strictObject({ id: recordId, data: districtSchema }),
    output: CHANGE_RESULT,
    run: ({ id, data }) => callRoute(districtById.PUT, { method: "PUT", params: { id }, body: data }),
  }),
  defineOperation({
    name: "districts.delete",
    kind: "delete",
    description: "Delete a district for good.",
    input: idInput,
    output: CHANGE_RESULT,
    run: ({ id }) => callRoute(districtById.DELETE, { method: "DELETE", params: { id } }),
  }),
]

/** Ad scripts run on every visitor's page, so new ad code can only be pasted in the admin panel itself. */
const ADS_OUTPUT: Shape = {
  ...fields("success", "updatedAt"),
  settings: { ...fields("enabled", "socialBar", "listFrequency", "placements"), units: fields("id", "name", "type", "width", "height") },
}

const adChoice = z.string().max(40).optional()
const placementChanges = z.record(z.string().max(40), z.record(z.string().max(40), z.strictObject({ wide: adChoice, laptop: adChoice, phone: adChoice })))
type PlacementChanges = z.infer<typeof placementChanges>
type Placements = Record<string, Record<string, object>>

function findUnknownAd(changes: PlacementChanges, settings: AdsSettings): string | undefined {
  const known = new Set([OFF, ...settings.units.map((unit) => unit.id)])
  const chosen = Object.values(changes).flatMap((positions) => Object.values(positions).flatMap((devices) => Object.values(devices)))
  return chosen.find((id) => id !== undefined && !known.has(id))
}

function mergePositions(current: Record<string, object> = {}, changes: PlacementChanges[string]) {
  const changed = Object.entries(changes).map(([position, devices]) => [position, { ...current[position], ...defined(devices) }])
  return { ...current, ...Object.fromEntries(changed) }
}

function mergePlacements(current: Placements, changes: PlacementChanges): Placements {
  const changed = Object.entries(changes).map(([page, positions]) => [page, mergePositions(current[page], positions)])
  return { ...current, ...Object.fromEntries(changed) }
}

const adsOperations: Operation[] = [
  defineOperation({ name: "ads.get", kind: "read", description: "Which ad shows on which page, position and device.", input: noInput, output: ADS_OUTPUT, run: () => callRoute(ads.GET) }),
  defineOperation({
    name: "ads.update",
    kind: "write",
    description: "Turn ads on or off, change how often they show, or move existing ads. This changes what the live site earns, so confirm first. New ad code can only be added in the admin panel.",
    input: z.strictObject({
      enabled: z.boolean().optional(),
      socialBar: z.boolean().optional(),
      listFrequency: z.enum(["fewer", "normal", "more"]).optional(),
      placements: placementChanges.optional().describe('page -> position -> device -> ad id, or "off"'),
    }),
    output: ADS_OUTPUT,
    run: async ({ placements = {}, ...switches }) => {
      const { settings } = await readAdsSettings()
      const unknown = findUnknownAd(placements, settings)
      if (unknown) return refused(`There is no ad called "${unknown}"`, 400)
      const merged = mergePlacements(settings.placements as Placements, placements)
      return callRoute(ads.PUT, { method: "PUT", body: { ...settings, ...defined(switches), placements: merged } })
    },
  }),
]

export const siteOperations: Operation[] = [...listOperations, ...RECORDS.flatMap(recordOperations), ...districtOperations, ...adsOperations]
