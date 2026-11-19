/**
 * The one entry point every Mail Workbench request goes through.
 *
 * A request is `{ v, op, ...payload }`; a response is `{ ok: true, value }` or
 * `{ ok: false, error: { code, message } }`. Nothing here throws at the caller:
 * a bad request, an unknown op, or a failing handler all come back as a
 * structured error so the Client never has to interpret a stack.
 */

import { AppError, ERROR_CODES, isExposedError } from './errors.js'

export const PROTOCOL_VERSION = 1

function failure(code, message) {
  // `details` is part of the carrier's failure shape (`ConnectionRpcFailure`).
  // Omitting it makes the browser reject the whole response with
  // "invalid server-response failure", which reads as a transport problem even
  // though the Host answered.
  return { ok: false, error: { code, message, details: {} } }
}

export function createDispatcher({ ops = {} } = {}) {
  const table = new Map(Object.entries(ops))

  return async function dispatch(payload) {
    if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
      return failure(ERROR_CODES.badRequest, 'payload must be an object')
    }

    if (payload.v !== PROTOCOL_VERSION) {
      return failure(
        ERROR_CODES.badRequest,
        `payload.v must be ${PROTOCOL_VERSION}, received ${String(payload.v)}`,
      )
    }

    const op = payload.op
    const handler = typeof op === 'string' ? table.get(op) : undefined

    if (typeof handler !== 'function') {
      return failure(ERROR_CODES.unknownOp, `unknown op: ${typeof op === 'string' ? op : String(op)}`)
    }

    try {
      return { ok: true, value: await handler(payload) }
    } catch (error) {
      if (isExposedError(error) || error instanceof AppError) {
        const details = error.details !== null && typeof error.details === 'object' && !Array.isArray(error.details)
          ? error.details
          : {}
        return { ok: false, error: { code: error.code, message: error.message, details } }
      }
      return failure(ERROR_CODES.internal, 'the Host failed to handle this request')
    }
  }
}
