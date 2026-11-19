/**
 * The carrier envelope for this plugin's exact route.
 *
 * An exact Fetch route is reached *before* the shared channel's own RPC
 * envelope layer, so the route owns the wire format itself. The browser posts
 *
 *     { type: 'client-request', rpcId, method, payload }
 *
 * and the carrier validates the reply against
 *
 *     { type: 'server-response', rpcId, result }
 *
 * Returning the bare `{ ok, value }` result instead makes the browser reject the
 * response with `connection: invalid server-response envelope`, which the panel
 * then reports as an unreachable transport — a misleading symptom for a working
 * request.
 */

export const CARRIER_METHOD = 'mail-workbench'

export const REQUEST_TYPE = 'client-request'
export const RESPONSE_TYPE = 'server-response'

function badRequestFailure(message) {
  return { ok: false, error: { code: 'bad_request', message, details: {} } }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

function isPlainRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isJson(request) {
  const type = request.headers.get('content-type')
  if (typeof type !== 'string') return false
  return type.split(';', 1)[0].trim().toLowerCase() === 'application/json'
}

/** The `{ type, rpcId, result }` reply the carrier expects. */
export function serverResponse(rpcId, result) {
  return json({ type: RESPONSE_TYPE, rpcId, result })
}

/**
 * Build the Fetch handler for the exact route.
 *
 * @param {{ dispatch: (payload: unknown) => Promise<object> }} deps
 */
export function createCarrierHandler({ dispatch } = {}) {
  if (typeof dispatch !== 'function') throw new TypeError('dispatch is required')

  return async function handle(request) {
    if (!isJson(request)) {
      return json({ ok: false, error: { code: 'bad_request', message: 'content-type must be application/json' } }, 415)
    }

    let body
    try {
      body = await request.json()
    } catch {
      return json({ ok: false, error: { code: 'bad_request', message: 'body is not JSON' } }, 400)
    }

    const input = isPlainRecord(body) ? body : undefined
    const rpcId = typeof input?.rpcId === 'string' ? input.rpcId : 'invalid-request'

    if (input?.type !== REQUEST_TYPE || typeof input.rpcId !== 'string'
      || input.method !== CARRIER_METHOD || !Object.hasOwn(input, 'payload')) {
      return serverResponse(rpcId, badRequestFailure('malformed carrier request'))
    }

    return serverResponse(rpcId, await dispatch(input.payload))
  }
}
