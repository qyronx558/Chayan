import { CONTENT_SCOPE, isConnectorEnabled } from "@/lib/mcp/config"
import { jsonResponse, notFound, oauthError, tooManyRequests } from "@/lib/mcp/http"
import { issueClientId, registrationSchema } from "@/lib/mcp/oauth/clients"

const HOUR_SEC = 3600

export async function POST(request: Request) {
  if (!isConnectorEnabled()) return notFound()
  const blocked = await tooManyRequests("register", request, 30, HOUR_SEC)
  if (blocked) return blocked
  const parsed = registrationSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return oauthError("invalid_redirect_uri", "Only Claude can connect to this site.")
  const { redirect_uris } = parsed.data
  return jsonResponse(
    {
      client_id: await issueClientId(redirect_uris),
      client_id_issued_at: Math.floor(Date.now() / 1000),
      redirect_uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: CONTENT_SCOPE,
    },
    { status: 201 }
  )
}
