import type { Session } from "next-auth"

/**
 * Lets `auth()` answer with the super admin a Claude request acts for. Kept free of Node
 * modules, because auth.ts is also bundled for the middleware and the browser.
 */
type SessionReader = () => Session | undefined

let readConnectorSession: SessionReader = () => undefined

/** Only src/lib/mcp/run-as.ts calls this. */
export function provideConnectorSession(reader: SessionReader): void {
  readConnectorSession = reader
}

/** Inside a Claude request `auth()` gives the connector's session; nothing changes elsewhere. */
export function withConnectorSession<Auth extends (...args: never[]) => unknown>(auth: Auth): Auth {
  const answer = (...args: Parameters<Auth>) => {
    const session = args.length === 0 ? readConnectorSession() : undefined
    return session ? Promise.resolve(session) : auth(...args)
  }
  return answer as Auth
}
