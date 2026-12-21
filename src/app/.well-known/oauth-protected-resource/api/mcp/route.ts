import { CONTENT_SCOPE, isConnectorEnabled, mcpResource, siteOrigin } from "@/lib/mcp/config"
import { jsonResponse, notFound } from "@/lib/mcp/http"

export const dynamic = "force-dynamic"

export function GET() {
  if (!isConnectorEnabled()) return notFound()
  return jsonResponse({
    resource: mcpResource(),
    authorization_servers: [siteOrigin()],
    scopes_supported: [CONTENT_SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "ChayanJobs admin",
  })
}
