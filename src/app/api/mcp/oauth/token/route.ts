import { CONTENT_SCOPE, isConnectorEnabled, mcpResource } from "@/lib/mcp/config"
import { jsonResponse, notFound, oauthError, readForm, tooManyRequests } from "@/lib/mcp/http"
import { ACCESS_LIFETIME_SEC, exchangeCode, refreshTokens, type TokenPair } from "@/lib/mcp/oauth/connections"

const WINDOW_SEC = 300

const tokenResponse = ({ accessToken, refreshToken }: TokenPair) =>
  jsonResponse({ access_token: accessToken, refresh_token: refreshToken, token_type: "Bearer", expires_in: ACCESS_LIFETIME_SEC, scope: CONTENT_SCOPE })

function requestTokens(form: URLSearchParams): Promise<TokenPair | null> {
  const field = (name: string) => form.get(name) ?? ""
  if (field("grant_type") === "refresh_token") return refreshTokens(field("refresh_token"), field("client_id"))
  return exchangeCode({ code: field("code"), clientId: field("client_id"), redirectUri: field("redirect_uri"), verifier: field("code_verifier") })
}

export async function POST(request: Request) {
  if (!isConnectorEnabled()) return notFound()
  const blocked = await tooManyRequests("token", request, 60, WINDOW_SEC)
  if (blocked) return blocked
  const form = await readForm(request)
  if (!form) return oauthError("invalid_request", "Send the fields as application/x-www-form-urlencoded.")
  if (!["authorization_code", "refresh_token"].includes(form.get("grant_type") ?? "")) return oauthError("unsupported_grant_type", "This grant type is not supported.")
  if (form.has("resource") && form.get("resource") !== mcpResource()) return oauthError("invalid_target", "This is not the address of this connector.")
  const tokens = await requestTokens(form)
  return tokens ? tokenResponse(tokens) : oauthError("invalid_grant", "This sign-in is no longer valid. Connect again.")
}
