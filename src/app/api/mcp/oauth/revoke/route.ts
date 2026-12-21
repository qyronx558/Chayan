import { isConnectorEnabled } from "@/lib/mcp/config"
import { jsonResponse, notFound, oauthError, readForm, tooManyRequests } from "@/lib/mcp/http"
import { revokeByToken } from "@/lib/mcp/oauth/connections"

const WINDOW_SEC = 300

export async function POST(request: Request) {
  if (!isConnectorEnabled()) return notFound()
  const blocked = await tooManyRequests("revoke", request, 60, WINDOW_SEC)
  if (blocked) return blocked
  const token = (await readForm(request))?.get("token")
  if (!token) return oauthError("invalid_request", "Send the token to end.")
  await revokeByToken(token)
  return jsonResponse({})
}
