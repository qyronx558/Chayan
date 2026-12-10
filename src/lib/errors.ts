import { NextResponse } from "next/server"
import { UserFacingError, isUserFacingError } from "@/lib/user-facing-error"

export { UserFacingError, isUserFacingError }

type Mapped = { message: string; status: number; extra?: Record<string, unknown> }

const MIGRATION_MESSAGE = "This feature needs the latest database migration. Run `npx prisma migrate deploy`, then try again."

/** Turn known Prisma failures into safe, useful responses. Returns null for anything else. */
function mapPrismaError(e: unknown): Mapped | null {
  if (!e || typeof e !== "object") return null
  const name = (e as { name?: unknown }).name
  const code = (e as { code?: unknown }).code
  if (name === "PrismaClientInitializationError" || name === "PrismaClientRustPanicError") {
    return { message: "The database is temporarily unavailable. Please try again shortly.", status: 503 }
  }
  if (typeof code !== "string" || !/^P\d{4}$/.test(code)) return null
  switch (code) {
    case "P1001":
    case "P1002":
    case "P1008":
    case "P1017":
    case "P2024":
      return { message: "The database is temporarily unavailable. Please try again shortly.", status: 503 }
    case "P2025":
    case "P2001":
      return { message: "Not found", status: 404 }
    case "P2002":
      return { message: "A record with these details already exists.", status: 409 }
    case "P2003":
    case "P2014":
      return { message: "This change conflicts with related records.", status: 409 }
    case "P2021":
    case "P2022":
      return { message: MIGRATION_MESSAGE, status: 503, extra: { migrate: true } }
    default:
      return null
  }
}

function describe(e: unknown): Mapped | null {
  if (isUserFacingError(e)) return { message: e.message, status: e.status }
  return mapPrismaError(e)
}

function logUnexpected(e: unknown, context?: string) {
  console.error(context ? `[api] ${context}:` : "[api] unexpected error:", e)
}

/**
 * A message that is safe to send to the client. Unexpected errors are logged
 * and replaced with `fallback`.
 */
export function publicErrorMessage(e: unknown, fallback: string, context?: string): string {
  const known = describe(e)
  if (known) return known.message
  logUnexpected(e, context ?? fallback)
  return fallback
}

/** HTTP status for an error: its own for known errors, otherwise `fallback`. */
export function errorStatus(e: unknown, fallback = 500): number {
  return describe(e)?.status ?? fallback
}

/**
 * Standard JSON error response for a catch block:
 * `{ success: false, error }` with a safe message and a fitting status.
 */
export function toErrorResponse(
  e: unknown,
  fallback: string,
  opts: { status?: number; context?: string } = {}
): NextResponse {
  const known = describe(e)
  if (!known) logUnexpected(e, opts.context ?? fallback)
  return NextResponse.json(
    { success: false, error: known?.message ?? fallback, ...(known?.extra ?? {}) },
    { status: known?.status ?? opts.status ?? 500 }
  )
}
