import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
import { CONTENT_SCOPE, isConnectorEnabled, RESOURCE_METADATA_PATH, siteOrigin, siteUrl } from "@/lib/mcp/config"
import { jsonResponse, notFound, tooManyRequests } from "@/lib/mcp/http"
import { identifyConnector, type ConnectorIdentity } from "@/lib/mcp/oauth/connections"
import { createConnectorServer } from "@/lib/mcp/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 120

const WINDOW_SEC = 300
const MAX_BODY_BYTES = 512 * 1024
const BROWSER_ORIGINS = ["https://claude.ai"]

function comesFromAnotherSite(request: Request): boolean {
  const origin = request.headers.get("origin")
  return origin !== null && origin !== siteOrigin() && !BROWSER_ORIGINS.includes(origin)
}

function readBearerToken(request: Request): string | null {
  return request.headers.get("authorization")?.match(/^Bearer (\S{1,200})$/i)?.[1] ?? null
}

async function askToSignIn(request: Request, hadToken: boolean): Promise<Response> {
  const blocked = await tooManyRequests("unauthorized", request, 60, WINDOW_SEC)
  if (blocked) return blocked
  const parts = [`resource_metadata="${siteUrl(RESOURCE_METADATA_PATH)}"`, `scope="${CONTENT_SCOPE}"`, ...(hadToken ? ['error="invalid_token"'] : [])]
  return jsonResponse({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": `Bearer ${parts.join(", ")}` } })
}

async function answer(request: Request, identity: ConnectorIdentity): Promise<Response> {
  const server = createConnectorServer(identity)
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true, maxRequestBodySize: MAX_BODY_BYTES })
  await server.connect(transport)
  const response = await transport.handleRequest(request)
  response.headers.set("Cache-Control", "no-store")
  return response
}

/** A failed lookup counts as "no": when the database cannot confirm the person, nobody gets in. */
async function identify(token: string | null): Promise<ConnectorIdentity | null | "unavailable"> {
  if (!token) return null
  try {
    return await identifyConnector(token)
  } catch (error) {
    console.error("[mcp] could not check the connection:", error)
    return "unavailable"
  }
}

export async function POST(request: Request) {
  if (!isConnectorEnabled()) return notFound()
  if (comesFromAnotherSite(request)) return jsonResponse({ error: "forbidden" }, { status: 403 })
  const token = readBearerToken(request)
  const identity = await identify(token)
  if (identity === "unavailable") return jsonResponse({ error: "temporarily_unavailable" }, { status: 503 })
  return identity ? answer(request, identity) : askToSignIn(request, token !== null)
}

/** Answers come back in the reply itself, so there is no stream to open and no session to close. */
const notAllowed = () => (isConnectorEnabled() ? jsonResponse({ error: "method_not_allowed" }, { status: 405, headers: { Allow: "POST" } }) : notFound())

export { notAllowed as DELETE, notAllowed as GET }
