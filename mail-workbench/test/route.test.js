import test from 'node:test'
import assert from 'node:assert/strict'

import { createCarrierHandler, CARRIER_METHOD, serverResponse } from '../lib/route.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'

/**
 * The wire format of this plugin's exact route.
 *
 * The regression this pins down: returning the bare `{ ok, value }` result made
 * the browser answer `connection: invalid server-response envelope`, which the
 * panel showed as an unreachable transport. The request had worked.
 */

const RPC_ID = 'rpc-1'

function carrier(payload, overrides = {}) {
  return JSON.stringify({
    type: 'client-request',
    rpcId: RPC_ID,
    method: CARRIER_METHOD,
    payload,
    ...overrides,
  })
}

function handlerFor(ops = {}) {
  return createCarrierHandler({ dispatch: createDispatcher({ ops }) })
}

function post(handler, body, headers = { 'content-type': 'application/json' }) {
  return handler(new Request('http://127.0.0.1/api/mail-workbench', { method: 'POST', headers, body }))
}

test('a successful call is wrapped in the carrier envelope the browser validates', async () => {
  const response = await post(handlerFor({ ping: () => 'pong' }), carrier({ v: PROTOCOL_VERSION, op: 'ping' }))

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    type: 'server-response',
    rpcId: RPC_ID,
    result: { ok: true, value: 'pong' },
  })
})

test('a plugin error is carried inside result, still as a valid envelope', async () => {
  const response = await post(handlerFor({}), carrier({ v: PROTOCOL_VERSION, op: 'nope.op' }))

  const body = await response.json()
  assert.equal(body.type, 'server-response')
  assert.equal(body.rpcId, RPC_ID)
  assert.equal(body.result.ok, false)
  assert.equal(body.result.error.code, 'unknown_op')
})

test('a request for another plugin method is refused inside the envelope', async () => {
  const response = await post(handlerFor({ ping: () => 'pong' }), carrier({ v: PROTOCOL_VERSION, op: 'ping' }, { method: 'network-proxy' }))

  const body = await response.json()
  assert.equal(body.type, 'server-response')
  assert.equal(body.result.ok, false)
  assert.equal(body.result.error.code, 'bad_request')
})

test('a bare payload without the carrier wrapper is refused, not misinterpreted', async () => {
  const response = await post(handlerFor({ ping: () => 'pong' }), JSON.stringify({ v: PROTOCOL_VERSION, op: 'ping' }))

  const body = await response.json()
  assert.equal(body.result.ok, false)
  assert.equal(body.result.error.code, 'bad_request')
})

test('a body that is not json is an http error, because there is no rpcId to answer', async () => {
  const response = await post(handlerFor({}), '{not json')
  assert.equal(response.status, 400)
})

test('a non-json content type is refused before the body is read', async () => {
  const response = await post(handlerFor({}), carrier({}), { 'content-type': 'text/plain' })
  assert.equal(response.status, 415)
})

test('the reply always names the request it answers', async () => {
  const response = await post(handlerFor({ ping: () => 1 }), carrier({ v: PROTOCOL_VERSION, op: 'ping' }, { rpcId: 'abc-42' }))

  assert.equal((await response.json()).rpcId, 'abc-42')
})

test('every failure carries code, message and details, or the browser rejects the reply', async () => {
  const handler = handlerFor({ ping: () => 1 })

  // Three distinct failure sources: an unknown op (dispatcher), a wrong carrier
  // method (route), and a bare payload (route).
  const cases = [
    await post(handler, carrier({ v: PROTOCOL_VERSION, op: 'nope.op' })),
    await post(handler, carrier({ v: PROTOCOL_VERSION, op: 'ping' }, { method: 'other' })),
    await post(handler, JSON.stringify({ v: PROTOCOL_VERSION, op: 'ping' })),
  ]

  for (const response of cases) {
    const body = await response.json()
    assert.equal(body.result.ok, false)
    const failure = body.result.error
    assert.equal(typeof failure.code, 'string', 'code is required')
    assert.equal(typeof failure.message, 'string', 'message is required')
    assert.equal(typeof failure.details, 'object', 'details is required by ConnectionRpcFailure')
    assert.ok(failure.details !== null && !Array.isArray(failure.details))
  }
})

test('a thrown AppError exposes its details instead of dropping them', async () => {
  const handler = handlerFor({
    gated: () => {
      const error = new (class extends Error {})('x')
      error.exposed = true
      error.code = 'gated'
      error.message = 'not cleared'
      error.details = { hits: ['调薪'] }
      throw error
    },
  })

  const response = await post(handler, carrier({ v: PROTOCOL_VERSION, op: 'gated' }))
  const body = await response.json()

  assert.deepEqual(body.result.error, { code: 'gated', message: 'not cleared', details: { hits: ['调薪'] } })
})

test('a bare error still becomes an internal failure with details', async () => {
  const handler = handlerFor({
    boom: () => {
      throw new Error('kaboom')
    },
  })

  const body = await (await post(handler, carrier({ v: PROTOCOL_VERSION, op: 'boom' }))).json()

  assert.equal(body.result.error.code, 'internal')
  assert.equal(typeof body.result.error.details, 'object')
})

test('the carrier method is the plugin id', () => {
  assert.equal(CARRIER_METHOD, 'mail-workbench')
})

test('serverResponse builds the documented shape', async () => {
  const response = serverResponse('x', { ok: true, value: 1 })
  assert.deepEqual(await response.json(), { type: 'server-response', rpcId: 'x', result: { ok: true, value: 1 } })
})

test('the handler refuses to be built without a dispatcher', () => {
  assert.throws(() => createCarrierHandler({}), /dispatch/u)
})
