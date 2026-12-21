import { z } from "zod"
import { publicErrorMessage } from "@/lib/errors"
import { prisma } from "@/lib/prisma"
import { rateLimit, type RateRule } from "@/lib/rate-limit"
import { runAsConnector } from "./run-as"
import { findOperation } from "./catalog"
import type { ConnectorIdentity } from "./oauth/connections"
import type { Operation, OperationKind } from "./operation"
import { project } from "./projection"

export type Outcome = { ok: true; result: unknown } | { ok: false; error: string }

const HOUR_SEC = 3600
const MAX_RESULT_CHARS = 120_000
const MAX_LOGGED_CHARS = 2000

/** A stolen connection or a misled Claude can only do so much before a person notices. */
const LIMITS: Record<OperationKind, Omit<RateRule, "key">> = {
  read: { max: 600, windowSec: HOUR_SEC },
  write: { max: 120, windowSec: HOUR_SEC },
  delete: { max: 15, windowSec: HOUR_SEC },
}

const refuse = (error: string): Outcome => ({ ok: false, error })

export interface OperationCall {
  kind: OperationKind
  name: string
  input: unknown
}

export async function executeOperation(call: OperationCall, identity: ConnectorIdentity): Promise<Outcome> {
  const operation = findOperation(call.name)
  if (!operation) return refuse(`There is no operation called "${call.name}". Use list_operations to see what is available.`)
  if (operation.kind !== call.kind) return refuse(`"${call.name}" must be called with admin_${operation.kind}.`)
  const parsed = operation.input.safeParse(call.input)
  if (!parsed.success) return refuse(`The input is not valid: ${z.prettifyError(parsed.error)}`)
  const limit = await rateLimit([{ key: `mcp:${call.kind}:${identity.session.user.id}`, ...LIMITS[call.kind] }])
  if (!limit.ok) return refuse(`The hourly limit for this kind of action is reached. Try again in ${Math.ceil(limit.retryAfter / 60)} minutes.`)
  return runOperation(operation, parsed.data, identity)
}

async function runOperation(operation: Operation, input: unknown, identity: ConnectorIdentity): Promise<Outcome> {
  try {
    if (operation.kind !== "read") await recordChange(operation, input, identity)
    const response = await runAsConnector(identity.session, () => operation.run(input, identity.session))
    return await toOutcome(response, operation)
  } catch (error) {
    return refuse(publicErrorMessage(error, "This did not work. Check the admin panel before trying again.", `mcp ${operation.name}`))
  }
}

/** Written before the change and allowed to fail it: nothing happens through Claude without a trace. */
async function recordChange({ name, kind }: Operation, input: unknown, { connectionId, session }: ConnectorIdentity): Promise<void> {
  await prisma.log.create({
    data: {
      action: kind === "delete" ? "CLAUDE_DELETE" : "CLAUDE_CHANGE",
      entity: "Claude",
      entityId: name,
      userId: session.user.id,
      details: `Asked through Claude (connection ${connectionId}): ${JSON.stringify(input)}`.slice(0, MAX_LOGGED_CHARS),
    },
  })
}

async function toOutcome(response: Response, operation: Operation): Promise<Outcome> {
  const body = (await response.json()) as Record<string, unknown>
  if (!response.ok) return refuse(typeof body.error === "string" ? body.error : "The request was refused.")
  const result = project(body, operation.output)
  if (JSON.stringify(result).length > MAX_RESULT_CHARS) return refuse("The answer is too large. Ask for fewer items or use a search.")
  return { ok: true, result }
}
