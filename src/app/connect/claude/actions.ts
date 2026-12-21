"use server"

import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { writeAuditLog } from "@/lib/moderation"
import { isConnectorEnabled } from "@/lib/mcp/config"
import { callbackUrl, readAuthorizeRequest, type AuthorizeRequest } from "@/lib/mcp/oauth/authorize-request"
import { clientNameFor } from "@/lib/mcp/oauth/clients"
import { approveConnection } from "@/lib/mcp/oauth/connections"
import { confirmWithSecondFactor, connectEligibility } from "@/lib/mcp/oauth/consent"

export interface ConsentState {
  error?: string
}

const EXPIRED = "This request is no longer valid. Start again from Claude."

const CODE_PROBLEM = {
  wrong: "That code is wrong or was already used. Wait for a new one and try again.",
  "too-many-attempts": "Too many attempts. Wait 15 minutes and try again.",
}

/** Everything is checked again here: an action can be called without the page. */
export async function allowClaude(params: AuthorizeRequest, _previous: ConsentState, form: FormData): Promise<ConsentState> {
  const request = isConnectorEnabled() ? await readAuthorizeRequest(params) : null
  const userId = (await auth())?.user?.id
  if (!request || !userId || (await connectEligibility(userId)) !== "ready") return { error: EXPIRED }
  const check = await confirmWithSecondFactor(userId, form.get("code"))
  if (check !== "right") return { error: CODE_PROBLEM[check] }
  const code = await approveConnection(userId, request)
  await writeAuditLog({ action: "CLAUDE_CONNECT", entity: "Claude", entityId: userId, userId, details: `Allowed ${clientNameFor(request.redirect_uri)} to manage content` })
  redirect(callbackUrl(request, { code }))
}

export async function refuseClaude(params: AuthorizeRequest): Promise<void> {
  const request = await readAuthorizeRequest(params)
  redirect(request ? callbackUrl(request, { error: "access_denied" }) : "/")
}
