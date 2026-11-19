/**
 * Errors that may cross the Host → Client boundary.
 *
 * Anything else is an internal failure: the dispatcher replaces its message
 * with a generic one so a stack trace or a mail subject never rides out on an
 * error field.
 */

/** Codes the Client is allowed to branch on. */
export const ERROR_CODES = Object.freeze({
  badRequest: 'bad_request',
  unknownOp: 'unknown_op',
  notFound: 'not_found',
  conflict: 'conflict',
  denied: 'denied',
  gated: 'gated',
  unavailable: 'unavailable',
  internal: 'internal',
})

/**
 * An error whose code and message are safe to hand to the Client.
 *
 * Handlers raise this instead of throwing bare errors; the dispatcher treats
 * any other thrown value as internal.
 */
export class AppError extends Error {
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'AppError'
    this.code = code
    // The browser validates the failure shape against `{ code, message, details }`.
    this.details = details === null || typeof details !== 'object' ? {} : details
    this.exposed = true
  }
}

export function isExposedError(error) {
  return Boolean(error) && typeof error === 'object' && error.exposed === true
    && typeof error.code === 'string' && typeof error.message === 'string'
}
