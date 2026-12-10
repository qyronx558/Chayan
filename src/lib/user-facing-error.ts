/**
 * An error whose message was written for the person using the app.
 * Only these messages reach API responses: every other error is logged on the
 * server and replaced by a generic fallback, so database, network and library
 * details never leak to clients.
 */
export class UserFacingError extends Error {
  readonly status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = "UserFacingError"
    this.status = status
  }
}

export function isUserFacingError(e: unknown): e is UserFacingError {
  return e instanceof UserFacingError
}
