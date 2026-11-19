import test from 'node:test'
import assert from 'node:assert/strict'

import {
  parseArgs, parseCapabilities, summarize, classify, probe, certificateFingerprint, EXIT, STEPS,
} from '../scripts/probe.mjs'

test('the probe needs a host and a user, and says which one is missing', () => {
  assert.throws(() => parseArgs([]), /--host is required/u)
  assert.throws(() => parseArgs(['--host', 'mail.corp.example']), /--user is required/u)
  assert.equal(EXIT.usage, 2)
})

test('a port that is not a port is refused', () => {
  assert.throws(() => parseArgs(['--host', 'h', '--user', 'u', '--port', '70000']), /--port must be a port/u)
})

test('an unknown option is refused rather than ignored', () => {
  assert.throws(() => parseArgs(['--host', 'h', '--user', 'u', '--sneaky', 'x']), /unknown option/u)
})

test('the defaults are the implicit TLS port and an SMTP submission port', () => {
  const options = parseArgs(['--host', 'mail.corp.example', '--user', 'CORP\\me', '--pass-env', 'P'])

  assert.equal(options.port, 993)
  assert.equal(options.insecure, false)
  assert.equal(options.smtpPort, 587)
  assert.equal(options.smtpHost, 'mail.corp.example', 'SMTP defaults to the same host')
  assert.equal(options.user, 'CORP\\me')
})

test('an explicit SMTP host is honoured', () => {
  const options = parseArgs(['--host', 'imap.corp.example', '--user', 'u', '--smtp-host', 'smtp.corp.example'])
  assert.equal(options.smtpHost, 'smtp.corp.example')
})

test('capabilities are lifted out of the greeting bracket', () => {
  assert.deepEqual(
    parseCapabilities('* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN AUTH=LOGIN CONDSTORE IDLE] ready'),
    ['IMAP4rev1', 'AUTH=PLAIN', 'AUTH=LOGIN', 'CONDSTORE', 'IDLE'],
  )
})

test('a greeting without a capability bracket yields nothing', () => {
  assert.deepEqual(parseCapabilities('* OK server ready'), [])
})

test('the summary answers the three questions the plan needs', () => {
  const summary = summarize(['IMAP4rev1', 'AUTH=PLAIN', 'CONDSTORE', 'IDLE'])

  assert.deepEqual(summary.authMechanisms, ['AUTH=PLAIN'])
  assert.equal(summary.condstore, true)
  assert.equal(summary.qresync, false)
  assert.equal(summary.idle, true)
})

test('a server without CONDSTORE is reported as needing reconciliation', () => {
  assert.equal(summarize(['IMAP4rev1', 'AUTH=PLAIN']).condstore, false)
})

test('failures are classified by layer', () => {
  assert.equal(classify({ code: 'ENOTFOUND' }), 'dns')
  assert.equal(classify({ code: 'ECONNREFUSED' }), 'network')
  assert.equal(classify({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' }), 'certificate')
  assert.equal(classify({ authenticationFailed: true }), 'credentials')
  assert.equal(classify({ code: 'SOMETHING' }), 'unknown')
})

test('a certificate fingerprint is a stable sha-256 over the DER bytes', () => {
  const pem = '-----BEGIN CERTIFICATE-----\nAQID\n-----END CERTIFICATE-----'
  const fingerprint = certificateFingerprint(pem)

  assert.match(fingerprint, /^[0-9a-f]{64}$/u)
  assert.equal(fingerprint, certificateFingerprint(pem))
  assert.equal(certificateFingerprint(''), null)
  assert.equal(certificateFingerprint(undefined), null)
})

function fakeSession({ capabilities = ['IMAP4rev1', 'AUTH=PLAIN'], failLogin = false, failSelect = false, failFetch = false, peerCertificate = null, systemVerified = true } = {}) {
  const calls = []
  return {
    calls,
    capabilities,
    peerCertificate,
    systemVerified,
    async login(user) { calls.push(['login', user]); if (failLogin) throw Object.assign(new Error('no'), { authenticationFailed: true }) },
    async select(path) { calls.push(['select', path]); if (failSelect) throw Object.assign(new Error('no'), { code: 'SELECT_FAILED' }) },
    async fetchOne() { calls.push(['fetchOne']); if (failFetch) throw Object.assign(new Error('no'), { code: 'FETCH_FAILED' }) },
    async close() { calls.push(['close']) },
  }
}

function options() {
  return { host: 'h', port: 993, user: 'u', password: 'p', smtpHost: 'h', smtpPort: 587, insecure: false, timeoutMs: 1000 }
}

const okSmtp = async () => true

test('a healthy server passes every step, in order, and the session is closed', async () => {
  const session = fakeSession({ peerCertificate: 'AQID' })

  const report = await probe({ options: options(), openSession: async () => session, probeSmtp: okSmtp })

  assert.equal(report.ok, true)
  assert.deepEqual(report.steps.map((entry) => entry.id), [...STEPS])
  assert.ok(report.steps.every((entry) => entry.status === 'pass'))
  assert.ok(session.calls.some(([name]) => name === 'close'))
  assert.match(report.certificate.fingerprint, /^[0-9a-f]{64}$/u)
})

test('a rejected login stops the walk and never claims the server wants NTLM', async () => {
  const report = await probe({ options: options(), openSession: async () => fakeSession({ failLogin: true }), probeSmtp: okSmtp })

  assert.equal(report.ok, false)
  const login = report.steps.find((entry) => entry.id === 'login')
  assert.equal(login.status, 'fail')
  assert.ok(!/ntlm/iu.test(login.message))
  assert.equal(report.steps.at(-1).status, 'skipped')
})

test('a certificate failure lands on the tls step and suggests pinning', async () => {
  const report = await probe({
    options: options(),
    openSession: async () => { throw Object.assign(new Error('self signed'), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' }) },
    probeSmtp: okSmtp,
  })

  const tls = report.steps.find((entry) => entry.id === 'tls')
  assert.equal(tls.status, 'fail')
  assert.equal(tls.reason, 'certificate')
  assert.match(tls.message, /证书/u)
  assert.equal(report.steps.find((entry) => entry.id === 'login').status, 'skipped')
})

test('a name that does not resolve fails at dns', async () => {
  const report = await probe({
    options: options(),
    openSession: async () => { throw Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' }) },
    probeSmtp: okSmtp,
  })

  assert.equal(report.steps[0].id, 'dns')
  assert.equal(report.steps[0].status, 'fail')
})

test('a server that advertises no capability is reported at that step', async () => {
  const report = await probe({ options: options(), openSession: async () => fakeSession({ capabilities: [] }), probeSmtp: okSmtp })

  assert.equal(report.steps.find((entry) => entry.id === 'capability').status, 'fail')
  assert.equal(report.steps.find((entry) => entry.id === 'login').status, 'skipped')
})

test('a mailbox that opens but yields no mail fails at fetch', async () => {
  const report = await probe({ options: options(), openSession: async () => fakeSession({ failFetch: true }), probeSmtp: okSmtp })

  assert.equal(report.steps.find((entry) => entry.id === 'select').status, 'pass')
  assert.equal(report.steps.find((entry) => entry.id === 'fetch').status, 'fail')
  assert.equal(report.steps.find((entry) => entry.id === 'smtp').status, 'skipped')
})

test('an SMTP server without STARTTLS fails the last step', async () => {
  const report = await probe({
    options: options(),
    openSession: async () => fakeSession(),
    probeSmtp: async () => { throw Object.assign(new Error('no starttls'), { code: 'SMTP_NO_STARTTLS' }) },
  })

  assert.equal(report.ok, false)
  assert.equal(report.steps.at(-1).id, 'smtp')
  assert.equal(report.steps.at(-1).status, 'fail')
})

test('the password never appears in the report', async () => {
  const report = await probe({ options: options(), openSession: async () => fakeSession(), probeSmtp: okSmtp })
  assert.ok(!JSON.stringify(report).includes('"p"'))
})
