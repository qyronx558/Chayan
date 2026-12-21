import { AsyncLocalStorage } from "node:async_hooks"
import type { Session } from "next-auth"
import { provideConnectorSession } from "./actor"

/**
 * The verified super admin of the current Claude request. Each request has its own, and
 * nothing a request contains can set it: only code that has checked the access token does.
 */
const connectorSession = new AsyncLocalStorage<Session>()

provideConnectorSession(() => connectorSession.getStore())

export function runAsConnector<T>(session: Session, work: () => T): T {
  return connectorSession.run(session, work)
}
