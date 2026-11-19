import test from 'node:test'
import assert from 'node:assert/strict'

import { tlsOptionsFor } from '../lib/transport.js'
import { resolveModelRoute } from '../lib/model.js'
import { SECURITY_MODES } from '../lib/accounts.js'

const base = { imapHost: 'mail.corp.example' }

test('the default trust mode reads the system roots, not just the bundled ones', () => {
  const options = tlsOptionsFor({ ...base, security: SECURITY_MODES.systemCa })

  assert.equal(options.servername, 'mail.corp.example')
  assert.equal(options.rejectUnauthorized, undefined, 'verification must stay on')
  assert.ok(Array.isArray(options.ca), 'a ca list is what lets an internal CA work')
  assert.ok(options.ca.length > 0)
})

test('the pinned mode trusts exactly the pinned certificate', () => {
  const pem = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----'

  const options = tlsOptionsFor({ ...base, security: SECURITY_MODES.pinned, pinnedCertificate: pem })

  assert.deepEqual(options.ca, [pem])
  assert.equal(options.rejectUnauthorized, undefined)
})

test('the escape hatch turns verification off and is not the default', () => {
  const insecure = tlsOptionsFor({ ...base, security: SECURITY_MODES.insecure })
  assert.equal(insecure.rejectUnauthorized, false)

  const defaulted = tlsOptionsFor({ ...base })
  assert.equal(defaulted.rejectUnauthorized, undefined)
})

test('a configured model route wins over the session default', () => {
  const ctx = { get: () => ({ currentSelection: () => ({ provider: 'p1', model: 'm1' }) }) }

  assert.deepEqual(resolveModelRoute(ctx, { provider: 'p2', model: 'm2' }), { provider: 'p2', model: 'm2' })
})

test('without an override the analysis follows the default model selection', () => {
  const ctx = { get: () => ({ currentSelection: () => ({ provider: 'p1', model: 'm1' }) }) }

  assert.deepEqual(resolveModelRoute(ctx, {}), { provider: 'p1', model: 'm1' })
})

test('no selection at all yields no route rather than a guess', () => {
  assert.equal(resolveModelRoute({ get: () => undefined }, {}), undefined)
  assert.equal(resolveModelRoute({ get: () => ({ currentSelection: () => undefined }) }, {}), undefined)
  assert.equal(resolveModelRoute({ get: () => { throw new Error('no service') } }, {}), undefined)
})

test('a half-configured override is ignored instead of producing a broken route', () => {
  const ctx = { get: () => ({ currentSelection: () => ({ provider: 'p1', model: 'm1' }) }) }

  assert.deepEqual(resolveModelRoute(ctx, { provider: 'p2' }), { provider: 'p1', model: 'm1' })
})
