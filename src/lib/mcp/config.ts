export const MCP_PATH = "/api/mcp"
export const CONSENT_PATH = "/connect/claude"
export const RESOURCE_METADATA_PATH = `/.well-known/oauth-protected-resource${MCP_PATH}`
export const CONTENT_SCOPE = "content"

/** Off until the site owner turns it on, so a deploy alone never opens this door. */
export const isConnectorEnabled = () => process.env.CLAUDE_CONNECTOR_ENABLED === "true"

/** Taken from configuration, never from the request, so a forged Host header cannot change it. */
export function siteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL
  if (!configured) throw new Error("NEXT_PUBLIC_APP_URL is not set")
  return new URL(configured).origin
}

export const siteUrl = (path: string) => `${siteOrigin()}${path}`

export const mcpResource = () => siteUrl(MCP_PATH)
