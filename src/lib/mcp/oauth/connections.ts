import type { McpConnection, Prisma } from "@prisma/client"
import type { Session } from "next-auth"
import { prisma } from "@/lib/prisma"
import { isSuperAdmin } from "@/lib/roles"
import { clientNameFor } from "./clients"
import type { AuthorizeRequest } from "./authorize-request"
import { hashSecret, looksLikeSecret, matchesChallenge, newSecret } from "./secrets"

const MINUTE_MS = 60_000
const DAY_MS = 86_400_000
const CODE_LIFETIME_MS = 5 * MINUTE_MS
export const ACCESS_LIFETIME_SEC = 60 * 60
const REFRESH_IDLE_MS = 30 * DAY_MS
const CONNECTION_LIFETIME_MS = 90 * DAY_MS
const KEEP_ENDED_MS = 30 * DAY_MS
/** Two refreshes at once are a client race; the same token later is a leak. */
const REFRESH_RACE_MS = MINUTE_MS
const TOUCH_EVERY_MS = 5 * MINUTE_MS

export interface TokenPair {
  accessToken: string
  refreshToken: string
}

export interface ConnectorIdentity {
  connectionId: string
  session: Session
}

const OWNER_FIELDS = { id: true, name: true, email: true, role: true, twoFactorEnabled: true, passwordChangedAt: true } satisfies Prisma.UserSelect
type Owner = Prisma.UserGetPayload<{ select: typeof OWNER_FIELDS }>
type OwnedConnection = McpConnection & { user: Owner }

const fromNow = (ms: number) => new Date(Date.now() + ms)
const isPast = (date: Date | null) => !date || date.getTime() <= Date.now()

/** Read again on every request: a demotion, a new password or 2FA switched off ends access at once. */
function isUsable({ user, revokedAt, expiresAt, createdAt }: OwnedConnection): boolean {
  if (revokedAt || isPast(expiresAt)) return false
  if (!isSuperAdmin(user.role) || !user.twoFactorEnabled) return false
  return !user.passwordChangedAt || user.passwordChangedAt <= createdAt
}

const findOwned = (where: Prisma.McpConnectionWhereUniqueInput) =>
  prisma.mcpConnection.findUnique({ where, include: { user: { select: OWNER_FIELDS } } })

const revoke = (id: string) => prisma.mcpConnection.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } })

/** Records the super admin's approval and returns the one-time code that Claude exchanges for tokens. */
export async function approveConnection(userId: string, request: AuthorizeRequest): Promise<string> {
  await deleteEndedConnections(userId)
  const code = newSecret("code")
  await prisma.mcpConnection.create({
    data: {
      userId,
      clientName: clientNameFor(request.redirect_uri),
      clientIdHash: hashSecret(request.client_id),
      redirectUri: request.redirect_uri,
      codeHash: hashSecret(code),
      codeChallenge: request.code_challenge,
      codeExpiresAt: fromNow(CODE_LIFETIME_MS),
      createdAt: new Date(),
      expiresAt: fromNow(CONNECTION_LIFETIME_MS),
    },
  })
  return code
}

function deleteEndedConnections(userId: string) {
  const now = new Date()
  return prisma.mcpConnection.deleteMany({
    where: { userId, OR: [{ expiresAt: { lt: now } }, { codeUsedAt: null, codeExpiresAt: { lt: now } }, { revokedAt: { lt: fromNow(-KEEP_ENDED_MS) } }] },
  })
}

function freshTokens(connectionExpiresAt: Date) {
  const pair: TokenPair = { accessToken: newSecret("access"), refreshToken: newSecret("refresh") }
  const refreshExpiresAt = new Date(Math.min(Date.now() + REFRESH_IDLE_MS, connectionExpiresAt.getTime()))
  const columns = {
    accessHash: hashSecret(pair.accessToken),
    accessExpiresAt: fromNow(ACCESS_LIFETIME_SEC * 1000),
    refreshHash: hashSecret(pair.refreshToken),
    refreshExpiresAt,
    refreshedAt: new Date(),
  }
  return { pair, columns }
}

export interface CodeExchange {
  code: string
  clientId: string
  redirectUri: string
  verifier: string
}

/** Null when refused. A code that is replayed, or sent with the wrong proof, ends its connection. */
export async function exchangeCode({ code, clientId, redirectUri, verifier }: CodeExchange): Promise<TokenPair | null> {
  if (!looksLikeSecret("code", code)) return null
  const connection = await findOwned({ codeHash: hashSecret(code) })
  if (!connection) return null
  const isGenuine =
    !connection.codeUsedAt &&
    !isPast(connection.codeExpiresAt) &&
    connection.clientIdHash === hashSecret(clientId) &&
    connection.redirectUri === redirectUri &&
    matchesChallenge(verifier, connection.codeChallenge)
  if (!isGenuine || !isUsable(connection)) {
    await revoke(connection.id)
    return null
  }
  const { pair, columns } = freshTokens(connection.expiresAt)
  const { count } = await prisma.mcpConnection.updateMany({
    where: { id: connection.id, codeUsedAt: null, revokedAt: null },
    data: { ...columns, codeUsedAt: new Date() },
  })
  if (count === 1) return pair
  await revoke(connection.id)
  return null
}

/** Null when refused. Every refresh replaces both tokens. */
export async function refreshTokens(refreshToken: string, clientId: string): Promise<TokenPair | null> {
  if (!looksLikeSecret("refresh", refreshToken)) return null
  const refreshHash = hashSecret(refreshToken)
  const connection = await findOwned({ refreshHash })
  if (!connection) {
    await endIfLeaked(refreshHash)
    return null
  }
  if (connection.clientIdHash !== hashSecret(clientId) || isPast(connection.refreshExpiresAt) || !isUsable(connection)) return null
  const { pair, columns } = freshTokens(connection.expiresAt)
  const { count } = await prisma.mcpConnection.updateMany({
    where: { id: connection.id, refreshHash, revokedAt: null },
    data: { ...columns, previousRefreshHash: refreshHash },
  })
  return count === 1 ? pair : null
}

async function endIfLeaked(previousRefreshHash: string): Promise<void> {
  const connection = await prisma.mcpConnection.findUnique({ where: { previousRefreshHash } })
  if (connection?.refreshedAt && connection.refreshedAt < fromNow(-REFRESH_RACE_MS)) await revoke(connection.id)
}

export async function identifyConnector(accessToken: string): Promise<ConnectorIdentity | null> {
  if (!looksLikeSecret("access", accessToken)) return null
  const connection = await findOwned({ accessHash: hashSecret(accessToken) })
  if (!connection || isPast(connection.accessExpiresAt) || !isUsable(connection)) return null
  await touch(connection)
  const { id, name, email, role } = connection.user
  return { connectionId: connection.id, session: { user: { id, name, email, role }, expires: connection.expiresAt.toISOString() } }
}

async function touch({ id, lastUsedAt }: McpConnection): Promise<void> {
  if (lastUsedAt && lastUsedAt > fromNow(-TOUCH_EVERY_MS)) return
  await prisma.mcpConnection.updateMany({ where: { id }, data: { lastUsedAt: new Date() } })
}

/** Ends the connection a token belongs to. Unknown tokens are ignored, as RFC 7009 asks. */
export async function revokeByToken(token: string): Promise<void> {
  const hash = hashSecret(token)
  await prisma.mcpConnection.updateMany({ where: { revokedAt: null, OR: [{ accessHash: hash }, { refreshHash: hash }] }, data: { revokedAt: new Date() } })
}

export function listConnections(userId: string) {
  return prisma.mcpConnection.findMany({
    where: { userId, revokedAt: null, codeUsedAt: { not: null }, expiresAt: { gt: new Date() }, refreshExpiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: { id: true, clientName: true, createdAt: true, lastUsedAt: true, expiresAt: true },
  })
}

export async function disconnect(userId: string, id: string): Promise<boolean> {
  const { count } = await prisma.mcpConnection.updateMany({ where: { id, userId, revokedAt: null }, data: { revokedAt: new Date() } })
  return count > 0
}

export async function disconnectAll(userId: string): Promise<number> {
  const { count } = await prisma.mcpConnection.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } })
  return count
}
