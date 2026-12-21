import { NextRequest, NextResponse } from "next/server"
import type { Session } from "next-auth"
import { z } from "zod"
import { siteUrl } from "./config"
import { fields, type Shape } from "./projection"

export type OperationKind = "read" | "write" | "delete"

export interface Operation<Input = unknown> {
  /** `area.action`, the name Claude calls. */
  name: string
  kind: OperationKind
  description: string
  input: z.ZodType<Input>
  output: Shape
  run: (input: Input, session: Session) => Promise<Response>
}

/** Keeps `run` typed by its own schema while the catalog holds operations of every input type. */
export const defineOperation = <Input>(operation: Operation<Input>) => operation as unknown as Operation

/** Admin route handlers, whose context types all differ. */
export type RouteHandler = (request: NextRequest, context: never) => Promise<Response>

interface RouteCall {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  params?: Record<string, string>
  query?: Record<string, string | number | boolean | undefined>
  body?: unknown
}

/** Runs an existing admin route in-process, so its validation, permission checks, audit and cache refresh all apply. */
export function callRoute(handler: RouteHandler, { method = "GET", params = {}, query = {}, body }: RouteCall = {}): Promise<Response> {
  const url = new URL(siteUrl("/api/mcp/route-call"))
  for (const [name, value] of Object.entries(query)) if (value !== undefined) url.searchParams.set(name, String(value))
  const request = new NextRequest(url, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
  })
  return handler(request, { params: Promise.resolve(params) } as never)
}

export const found = (data: unknown) => NextResponse.json({ success: true, data })
export const refused = (error: string, status: number) => NextResponse.json({ success: false, error }, { status })

export const recordId = z.string().regex(/^[\w-]{1,60}$/, "This is not a valid id")
export const idInput = z.strictObject({ id: recordId })
export const noInput = z.strictObject({})
export const pageNumber = z.number().int().min(1).max(10_000).default(1)
export const pageLimit = z.number().int().min(1).max(50).default(20)

const SAVED_RECORD: Shape = fields("id", "title", "name", "slug", "status", "moderation", "published", "enabled", "isActive")

/** Enough to confirm what a change did, and nothing more. */
export const CHANGE_RESULT: Shape = {
  ...fields("success", "id", "status", "updated", "deleted", "added", "skipped", "queued", "done", "closed", "errors", "error", "target"),
  data: SAVED_RECORD,
}

export type Row = Record<string, unknown>

export const defined = (record: Row): Row => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined))

const withoutDefault = (field: unknown) => (field instanceof z.ZodDefault ? field.unwrap() : field) as z.ZodType

/** The same fields, all optional and without defaults, so an edit only touches what was named. */
export function changesOf(shape: z.ZodRawShape) {
  const optional = Object.entries(shape).map(([name, field]) => [name, withoutDefault(field).optional()])
  return z
    .strictObject(Object.fromEntries(optional) as Record<string, z.ZodType>)
    .refine((changes) => Object.keys(defined(changes)).length > 0, "Name at least one field to change")
}
