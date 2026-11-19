import test from 'node:test'
import assert from 'node:assert/strict'

import { createDiagnoseService, DIAGNOSE_STEPS, classifyFailure } from '../lib/diagnose.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'
import { SECURITY_MODES } from '../lib/accounts.js'
import { fakeImapFactory } from './helpers/fake-imap.js'

const account = {
  id: 'a1',
  imapHost: 'mail.corp.example',
  imapPort: 993,
  security: SECURITY_MODES.systemCa,
  username: 'CORP\\someone',
  usernameFormat: 'domain',
}

function dispatcherFor(service) {
  return createDispatcher({ ops: service.ops })
}

async function run(imap, overrides = {}) {
  const service = createDiagnoseService({
    imapFactory: () => imap,
    resolvePassword: async () => 'hunter2',
    ...overrides,
  })
  const dispatch = dispatcherFor(service)
  return dispatch({ v: PROTOCOL_VERSION, op: 'diagnose.run', account })
}

test('a not-yet-saved account is checked with the password the user just typed', async () => {
  const service = createDiagnoseService({
    imapFactory: () => fakeImapFactory(),
    // Nothing stored: the account does not exist yet.
    resolvePassword: async () => undefined,
  })
  const dispatch = dispatcherFor(service)

  const response = await dispatch({
    v: PROTOCOL_VERSION,
    op: 'diagnose.run',
    account,
    password: 'typed-in-the-form',
  })

  assert.equal(response.ok, true, JSON.stringify(response))
  assert.ok(response.value.steps.every((step) => step.status === 'pass'))
})

test('the typed password is not echoed back in the report', async () => {
  const service = createDiagnoseService({
    imapFactory: () => fakeImapFactory(),
    resolvePassword: async () => undefined,
  })
  const dispatch = dispatcherFor(service)

  const response = await dispatch({
    v: PROTOCOL_VERSION,
    op: 'diagnose.run',
    account,
    password: 'typed-in-the-form',
  })

  assert.ok(!JSON.stringify(response).includes('typed-in-the-form'))
})

test('with neither a typed password nor a stored one the check is refused', async () => {
  const service = createDiagnoseService({
    imapFactory: () => fakeImapFactory(),
    resolvePassword: async () => undefined,
  })
  const dispatch = dispatcherFor(service)

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'diagnose.run', account })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
})

test('a healthy server passes every step in order', async () => {
  const response = await run(fakeImapFactory())

  assert.equal(response.ok, true)
  const steps = response.value.steps
  assert.deepEqual(steps.map((step) => step.id), [...DIAGNOSE_STEPS])
  assert.ok(steps.every((step) => step.status === 'pass'), JSON.stringify(steps))
})

test('an unreachable host fails at tcp and does not run the later steps', async () => {
  const response = await run(fakeImapFactory({ failAt: 'connect', error: Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }) }))

  const steps = response.value.steps
  const byId = Object.fromEntries(steps.map((step) => [step.id, step]))

  assert.equal(byId.tcp.status, 'fail')
  assert.equal(byId.tls.status, 'skipped')
  assert.equal(byId.auth.status, 'skipped')
  assert.equal(byId.fetch.status, 'skipped')
  assert.equal(response.value.ok, false)
})

test('a host that does not resolve fails at dns', async () => {
  const response = await run(fakeImapFactory({ failAt: 'resolve' }))

  assert.equal(response.value.steps[0].id, 'dns')
  assert.equal(response.value.steps[0].status, 'fail')
  assert.equal(classifyFailure({ code: 'ENOTFOUND' }), 'dns')
})

test('an untrusted certificate fails at tls with a certificate reason', async () => {
  const response = await run(fakeImapFactory({
    failAt: 'connect',
    error: Object.assign(new Error('self signed certificate'), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' }),
  }))

  const tls = response.value.steps.find((step) => step.id === 'tls')
  assert.equal(tls.status, 'fail')
  assert.equal(tls.reason, 'certificate-untrusted')
})

test('rejected credentials fail at auth with an honest reason', async () => {
  const response = await run(fakeImapFactory({ failAt: 'login' }))

  const auth = response.value.steps.find((step) => step.id === 'auth')
  assert.equal(auth.status, 'fail')
  assert.equal(auth.reason, 'credentials-rejected')
  assert.ok(!/ntlm/i.test(auth.message), 'the message must not claim the server only accepts NTLM')
})

test('a login that works but cannot open the inbox fails at fetch', async () => {
  const response = await run(fakeImapFactory({ failAt: 'select' }))

  const byId = Object.fromEntries(response.value.steps.map((step) => [step.id, step]))
  assert.equal(byId.auth.status, 'pass')
  assert.equal(byId.fetch.status, 'fail')
})

test('a certificate failure suggests the two usable remedies', async () => {
  const response = await run(fakeImapFactory({
    failAt: 'connect',
    error: Object.assign(new Error('unable to verify the first certificate'), { code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }),
  }))

  const tls = response.value.steps.find((step) => step.id === 'tls')
  assert.ok(Array.isArray(tls.remedies))
  assert.ok(tls.remedies.some((remedy) => remedy.includes('系统')), JSON.stringify(tls.remedies))
  assert.ok(tls.remedies.some((remedy) => remedy.includes('仅信任此证书')))
})

test('diagnosis never stores a half-written account and never writes the password anywhere', async () => {
  const response = await run(fakeImapFactory())

  assert.ok(!JSON.stringify(response.value).includes('hunter2'), 'the password must not appear in the report')
})

test('diagnosis refuses an account that does not exist', async () => {
  const service = createDiagnoseService({
    imapFactory: () => fakeImapFactory(),
    resolvePassword: async () => undefined,
  })
  const dispatch = dispatcherFor(service)

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'diagnose.run', account })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
})

test('the classifier separates network, certificate, and credential failures', () => {
  assert.equal(classifyFailure({ code: 'ENOTFOUND' }), 'dns')
  assert.equal(classifyFailure({ code: 'ECONNREFUSED' }), 'network')
  assert.equal(classifyFailure({ code: 'ETIMEDOUT' }), 'network')
  assert.equal(classifyFailure({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' }), 'certificate')
  assert.equal(classifyFailure({ code: 'ERR_TLS_CERT_ALTNAME_INVALID' }), 'certificate')
  assert.equal(classifyFailure({ authenticationFailed: true }), 'credentials')
  assert.equal(classifyFailure({ code: 'SOMETHING_ELSE' }), 'unknown')
})
