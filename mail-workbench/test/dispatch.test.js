import test from 'node:test'
import assert from 'node:assert/strict'

import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'
import { AppError } from '../lib/errors.js'

test('an unknown op comes back as a structured error, not a thrown stack', async () => {
  const dispatch = createDispatcher({ ops: {} })

  const response = await dispatch({ v: 1, op: 'accounts.nope' })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'unknown_op')
  assert.equal(typeof response.error.message, 'string')
  assert.ok(response.error.message.length > 0)
})

test('a payload without a protocol version is refused as a bad request', async () => {
  const dispatch = createDispatcher({ ops: { ping: () => 'pong' } })

  const response = await dispatch({ op: 'ping' })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
})

test('a payload from another protocol version is refused as a bad request', async () => {
  const dispatch = createDispatcher({ ops: { ping: () => 'pong' } })

  const response = await dispatch({ v: PROTOCOL_VERSION + 1, op: 'ping' })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
})

test('a non-object payload is refused as a bad request', async () => {
  const dispatch = createDispatcher({ ops: { ping: () => 'pong' } })

  for (const payload of [undefined, null, 'ping', 42]) {
    const response = await dispatch(payload)
    assert.equal(response.ok, false, `payload ${String(payload)}`)
    assert.equal(response.error.code, 'bad_request')
  }
})

test('a known op returns its value under ok', async () => {
  const dispatch = createDispatcher({ ops: { ping: () => 'pong' } })

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'ping' })

  assert.deepEqual(response, { ok: true, value: 'pong' })
})

test('a handler that throws is reported as an internal error without leaking the stack', async () => {
  const dispatch = createDispatcher({
    ops: {
      boom: () => {
        throw new Error('kaboom at secret@example.com')
      },
    },
  })

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'boom' })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'internal')
  assert.ok(!response.error.message.includes('kaboom'), 'raw handler message must not cross the boundary')
  assert.ok(!('stack' in response.error))
})

test('a handler that rejects is reported as an internal error', async () => {
  const dispatch = createDispatcher({ ops: { boom: async () => Promise.reject(new Error('nope')) } })

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'boom' })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'internal')
})

test('an AppError carries its code and message across the boundary', async () => {
  const dispatch = createDispatcher({
    ops: {
      gated: () => {
        throw new AppError('gated', 'this mail is not cleared for analysis')
      },
    },
  })

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'gated' })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'gated')
  assert.equal(response.error.message, 'this mail is not cleared for analysis')
})

test('a bare error that happens to carry a code is not trusted', async () => {
  const dispatch = createDispatcher({
    ops: {
      leaky: () => {
        const error = new Error('ETIMEDOUT dialing 10.0.0.7:993')
        error.code = 'ETIMEDOUT'
        throw error
      },
    },
  })

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'leaky' })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'internal')
  assert.ok(!response.error.message.includes('10.0.0.7'))
})
