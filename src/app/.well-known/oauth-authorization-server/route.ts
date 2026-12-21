import { CONSENT_PATH, CONTENT_SCOPE, isConnectorEnabled, siteOrigin, siteUrl } from "@/lib/mcp/config"
import { jsonResponse, notFound } from "@/lib/mcp/http"

export const dynamic = "force-dynamic"

export function GET() {
  if (!isConnectorEnabled()) return notFound()
  return jsonResponse({
    issuer: siteOrigin(),
    authorization_endpoint: siteUrl(CONSENT_PATH),
    token_endpoint: siteUrl("/api/mcp/oauth/token"),
    registration_endpoint: siteUrl("/api/mcp/oauth/register"),
    revocation_endpoint: siteUrl("/api/mcp/oauth/revoke"),
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [CONTENT_SCOPE],
    authorization_response_iss_parameter_supported: true,
  })
}
