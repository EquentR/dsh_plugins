import test from 'node:test'
import assert from 'node:assert/strict'

import { createAccountService } from '../lib/accounts.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'
import { AppError } from '../lib/errors.js'
import { memoryTable } from './helpers/memory-table.js'
import { fakeCredentials } from './helpers/fake-credentials.js'

function dispatcherFor(service) {
  return createDispatcher({ ops: service.ops })
}

async function call(dispatch, op, extra = {}) {
  return dispatch({ v: PROTOCOL_VERSION, op, ...extra })
}

function freshService() {
  const table = memoryTable()
  const credentials = fakeCredentials()
  return { table, credentials, service: createAccountService({ table, credentials }) }
}

const validInput = {
  label: '工作邮箱',
  address: 'someone@corp.example',
  imapHost: 'mail.corp.example',
  imapPort: 993,
  smtpHost: 'smtp.corp.example',
  smtpPort: 587,
  username: 'CORP\\someone',
  usernameFormat: 'domain',
  security: 'system-ca',
  syncRangeDays: 30,
  aiEnabled: true,
}

test('a saved account is listed with its security state and no password', async () => {
  const { service } = freshService()
  const dispatch = dispatcherFor(service)

  const saved = await call(dispatch, 'accounts.save', { account: validInput, password: 'hunter2' })
  assert.equal(saved.ok, true)

  const listed = await call(dispatch, 'accounts.list')
  assert.equal(listed.ok, true)
  assert.equal(listed.value.accounts.length, 1)

  const account = listed.value.accounts[0]
  assert.equal(account.label, '工作邮箱')
  assert.equal(account.security, 'system-ca')
  assert.ok(!('pass' in account))
  assert.ok(!('password' in account))
  assert.ok(!JSON.stringify(listed.value).includes('hunter2'), 'password must not ride out on the list')
})

test('saving an account writes the password to the credential store, never to the account row', async () => {
  const { table, credentials, service } = freshService()
  const dispatch = dispatcherFor(service)

  const saved = await call(dispatch, 'accounts.save', { account: validInput, password: 'hunter2' })
  assert.equal(saved.ok, true)

  const row = table.get(saved.value.account.id)
  assert.ok(!JSON.stringify(row).includes('hunter2'))
  assert.equal(credentials.get(`mail-workbench/${saved.value.account.id}`), 'hunter2')
})

test('saving without a password keeps the stored one', async () => {
  const { credentials, service } = freshService()
  const dispatch = dispatcherFor(service)

  const saved = await call(dispatch, 'accounts.save', { account: validInput, password: 'hunter2' })
  const id = saved.value.account.id

  await call(dispatch, 'accounts.save', { account: { ...validInput, id, label: '改名了' } })

  assert.equal(credentials.get(`mail-workbench/${id}`), 'hunter2')
  const listed = await call(dispatch, 'accounts.list')
  assert.equal(listed.value.accounts[0].label, '改名了')
})

test('an account can be saved with only the four things a user actually knows', async () => {
  const { service } = freshService()
  const dispatch = dispatcherFor(service)

  // Address, server, username, password. No ports, no label, no username format,
  // no SMTP host — the Host fills those in.
  const saved = await call(dispatch, 'accounts.save', {
    account: {
      address: 'someone@corp.example',
      imapHost: 'mail.corp.example',
      username: 'someone',
    },
    password: 'hunter2',
  })

  assert.equal(saved.ok, true, JSON.stringify(saved))

  const account = saved.value.account
  assert.equal(account.label, 'someone@corp.example', 'the label falls back to the address')
  assert.equal(account.smtpHost, 'mail.corp.example', 'SMTP falls back to the IMAP host')
  assert.equal(account.imapPort, 993)
  assert.equal(account.smtpPort, 587)
  assert.equal(account.usernameFormat, 'domain', 'the common case is DOMAIN\\user')
  assert.equal(account.security, 'system-ca', 'verification is on by default')
  assert.equal(account.syncRangeDays, 30)
  assert.equal(account.aiEnabled, true)
})

test('a stored password is never echoed back on the saved account', async () => {
  const { service } = freshService()
  const dispatch = dispatcherFor(service)

  const saved = await call(dispatch, 'accounts.save', { account: validInput, password: 'hunter2' })

  assert.ok(!JSON.stringify(saved.value).includes('hunter2'))
  assert.equal(saved.value.account.hasPassword, true)
})

test('a rejected account input is refused with a coded error and stores nothing', async () => {
  const { table, service } = freshService()
  const dispatch = dispatcherFor(service)

  const response = await call(dispatch, 'accounts.save', {
    account: { ...validInput, imapPort: 70000 },
    password: 'hunter2',
  })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
  assert.equal(table.size, 0)
})

test('an empty password on a first save is refused', async () => {
  const { table, service } = freshService()
  const dispatch = dispatcherFor(service)

  const response = await call(dispatch, 'accounts.save', { account: validInput, password: '' })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
  assert.equal(table.size, 0)
})

test('a pinned-certificate account must carry the certificate it pins', async () => {
  const { service } = freshService()
  const dispatch = dispatcherFor(service)

  const response = await call(dispatch, 'accounts.save', {
    account: { ...validInput, security: 'pinned' },
    password: 'hunter2',
  })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
})

test('disabling an account keeps its data and marks it disabled', async () => {
  const { table, service } = freshService()
  const dispatch = dispatcherFor(service)

  const saved = await call(dispatch, 'accounts.save', { account: validInput, password: 'hunter2' })
  const id = saved.value.account.id

  const disabled = await call(dispatch, 'accounts.disable', { id, disabled: true })
  assert.equal(disabled.ok, true)

  const listed = await call(dispatch, 'accounts.list')
  assert.equal(listed.value.accounts[0].enabled, false)
  assert.equal(table.size, 1)
})

test('deleting an account removes the row and its credential', async () => {
  const { table, credentials, service } = freshService()
  const dispatch = dispatcherFor(service)

  const saved = await call(dispatch, 'accounts.save', { account: validInput, password: 'hunter2' })
  const id = saved.value.account.id

  const deleted = await call(dispatch, 'accounts.delete', { id })
  assert.equal(deleted.ok, true)

  assert.equal(table.size, 0)
  assert.equal(credentials.get(`mail-workbench/${id}`), undefined)

  const listed = await call(dispatch, 'accounts.list')
  assert.equal(listed.value.accounts.length, 0)
})

test('deleting an account that does not exist is reported as not found', async () => {
  const { service } = freshService()
  const dispatch = dispatcherFor(service)

  const response = await call(dispatch, 'accounts.delete', { id: 'nope' })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'not_found')
})

test('a failing credential write leaves no half-written account', async () => {
  const table = memoryTable()
  const credentials = fakeCredentials({ failWrite: true })
  const service = createAccountService({ table, credentials })
  const dispatch = dispatcherFor(service)

  const response = await call(dispatch, 'accounts.save', { account: validInput, password: 'hunter2' })

  assert.equal(response.ok, false)
  assert.equal(table.size, 0)
})

test('the security mode decides how the account is trusted', async () => {
  const { service } = freshService()
  const dispatch = dispatcherFor(service)

  const pinned = await call(dispatch, 'accounts.save', {
    account: { ...validInput, security: 'pinned', pinnedCertificate: '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----' },
    password: 'hunter2',
  })
  assert.equal(pinned.ok, true)

  const listed = await call(dispatch, 'accounts.list')
  const account = listed.value.accounts[0]
  assert.equal(account.security, 'pinned')
  assert.match(account.pinnedCertificateFingerprint, /^[0-9a-f]{64}$/)
})

test('an account that allows an untrusted certificate is reported as risky', async () => {
  const { service } = freshService()
  const dispatch = dispatcherFor(service)

  await call(dispatch, 'accounts.save', {
    account: { ...validInput, security: 'insecure' },
    password: 'hunter2',
  })

  const listed = await call(dispatch, 'accounts.list')
  assert.equal(listed.value.accounts[0].riskyTrust, true)
})

test('a supported username format is accepted and an unknown one is refused', async () => {
  const { service } = freshService()
  const dispatch = dispatcherFor(service)

  const upn = await call(dispatch, 'accounts.save', {
    account: { ...validInput, username: 'someone@corp.example', usernameFormat: 'upn' },
    password: 'hunter2',
  })
  assert.equal(upn.ok, true)

  const bogus = await call(dispatch, 'accounts.save', {
    account: { ...validInput, usernameFormat: 'kerberos' },
    password: 'hunter2',
  })
  assert.equal(bogus.ok, false)
  assert.equal(bogus.error.code, 'bad_request')
})

test('a bad address is refused', async () => {
  const { service } = freshService()
  const dispatch = dispatcherFor(service)

  const response = await call(dispatch, 'accounts.save', {
    account: { ...validInput, address: 'not-an-address' },
    password: 'hunter2',
  })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
})

test('the service refuses to construct without its ports', () => {
  assert.throws(() => createAccountService({}), TypeError)
  assert.throws(() => createAccountService({ table: memoryTable() }), TypeError)
})

test('a disabled account is not handed to the sync engine', async () => {
  const { service } = freshService()
  const dispatch = dispatcherFor(service)

  const saved = await call(dispatch, 'accounts.save', { account: validInput, password: 'hunter2' })
  await call(dispatch, 'accounts.disable', { id: saved.value.account.id, disabled: true })

  assert.deepEqual(service.activeAccounts(), [])
  await call(dispatch, 'accounts.disable', { id: saved.value.account.id, disabled: false })
  assert.equal(service.activeAccounts().length, 1)
})
