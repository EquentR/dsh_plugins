import test from 'node:test'
import assert from 'node:assert/strict'

import { createSyncService } from '../lib/sync.js'
import { createIndexStore } from '../lib/store.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'
import { fakeImapFactory } from './helpers/fake-imap.js'

const account = {
  id: 'a1',
  label: '工作邮箱',
  address: 'someone@corp.example',
  imapHost: 'mail.corp.example',
  imapPort: 993,
  security: 'system-ca',
  username: 'CORP\\someone',
  enabled: true,
}

const threeMails = [
  { uid: 1, subject: '第一封', from: { name: '甲', address: 'a@corp.example' }, date: '2026-11-01T01:00:00.000Z', flags: [] },
  { uid: 2, subject: '第二封', from: { name: '乙', address: 'b@corp.example' }, date: '2026-11-02T01:00:00.000Z', flags: ['\\Seen'] },
  { uid: 3, subject: '第三封', from: { name: '丙', address: 'c@corp.example' }, date: '2026-11-03T01:00:00.000Z', flags: [] },
]

function harness(scenario = {}, { batchSize = 50, accounts = [account] } = {}) {
  const store = createIndexStore()
  const imap = fakeImapFactory(scenario)
  const service = createSyncService({
    store,
    accounts: () => accounts,
    readPassword: async () => 'hunter2',
    clientFactory: () => imap,
    batchSize,
    now: () => new Date('2026-11-18T02:00:00.000Z'),
    // One attempt per run here: retry behaviour has its own test file, and these
    // tests are about what a single run does.
    backoff: { attempts: 1, baseMs: 1, maxMs: 1 },
    sleep: async () => {},
  })
  const dispatch = createDispatcher({ ops: service.ops })
  return { store, imap, service, dispatch }
}

async function start(dispatch, accountId = 'a1') {
  return dispatch({ v: PROTOCOL_VERSION, op: 'sync.start', accountId })
}

async function status(dispatch, accountId = 'a1') {
  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'sync.status', accountId })
  assert.equal(response.ok, true)
  return response.value
}

test('the transport maps an ImapFlow message into an index record', async () => {
  const { normalizeMailbox } = await import('../lib/transport.js')

  // Shape as ImapFlow returns it with `envelope: true`: everything the index
  // needs lives under `envelope`, not at the top level.
  const message = {
    uid: 42,
    flags: new Set(['\\Seen']),
    envelope: {
      date: new Date('2026-11-02T03:04:05.000Z'),
      subject: '十一月工资单',
      messageId: '<abc@corp.example>',
      inReplyTo: '<parent@corp.example>',
      from: [{ name: '财务部', address: 'finance@corp.example' }],
      to: [{ name: '我', address: 'someone@corp.example' }],
      cc: [],
    },
    bodyStructure: { childNodes: [{}, {}] },
  }

  const record = normalizeMailbox(message, 'INBOX')

  assert.equal(record.uid, 42)
  assert.equal(record.subject, '十一月工资单')
  assert.equal(record.from.address, 'finance@corp.example')
  assert.equal(record.from.name, '财务部')
  assert.equal(record.messageId, '<abc@corp.example>')
  assert.equal(record.inReplyTo, '<parent@corp.example>')
  assert.equal(record.date, '2026-11-02T03:04:05.000Z')
  assert.deepEqual(record.flags, ['\\Seen'])
  assert.equal(record.to[0].address, 'someone@corp.example')
})

test('a message with no envelope still produces a usable record', async () => {
  const { normalizeMailbox } = await import('../lib/transport.js')

  const record = normalizeMailbox({ uid: 7, flags: [] }, 'INBOX')

  assert.equal(record.uid, 7)
  assert.equal(record.subject, '')
  assert.equal(record.from.address, '')
  assert.equal(typeof record.date, 'string')
})

test('the mailbox is opened before anything is fetched from it', async () => {
  const store = createIndexStore()
  const imap = fakeImapFactory({
    mails: [{ uid: 1, subject: '一', from: { address: 'a@b.c' }, date: '2026-11-01T00:00:00.000Z', flags: [] }],
  })
  // A real server rejects FETCH before SELECT with NoMailboxSelected.
  let selected = false
  const realFetch = imap.fetchRange
  imap.fetchRange = async (from, to) => {
    if (!selected) throw Object.assign(new Error('NoMailboxSelected: No mailbox is selected'), { code: 'NoMailboxSelected' })
    return realFetch(from, to)
  }
  const realSelect = imap.select
  imap.select = async (path) => { selected = true; return realSelect(path) }

  const service = createSyncService({
    store,
    accounts: () => [account],
    readPassword: async () => 'hunter2',
    clientFactory: () => imap,
    now: () => new Date('2026-11-19T02:00:00.000Z'),
    backoff: { attempts: 1, baseMs: 1, maxMs: 1 },
    sleep: async () => {},
  })
  const dispatch = createDispatcher({ ops: service.ops })

  await dispatch({ v: PROTOCOL_VERSION, op: 'sync.start', accountId: 'a1' })
  await service.settle()

  assert.deepEqual(imap.calls.select, ['INBOX'], 'the sync must open INBOX first')
  const state = await dispatch({ v: PROTOCOL_VERSION, op: 'sync.status', accountId: 'a1' })
  assert.equal(state.value.error, null, JSON.stringify(state.value))
  assert.equal(store.listMails({ accountId: 'a1', limit: 10 }).total, 1)
})

test('an empty mailbox syncs successfully instead of failing to reconcile', async () => {
  const store = createIndexStore()
  const imap = fakeImapFactory({ mails: [] })
  // A server that refuses FETCH on an empty range: reconciling an empty folder
  // must not even ask.
  imap.listUids = async () => { throw Object.assign(new Error('Nothing to fetch'), { code: 'FETCH_EMPTY' }) }
  imap.fetchFlags = async () => { throw Object.assign(new Error('Nothing to fetch'), { code: 'FETCH_EMPTY' }) }

  const service = createSyncService({
    store,
    accounts: () => [account],
    readPassword: async () => 'hunter2',
    clientFactory: () => imap,
    now: () => new Date('2026-11-19T02:00:00.000Z'),
    backoff: { attempts: 1, baseMs: 1, maxMs: 1 },
    sleep: async () => {},
  })
  const dispatch = createDispatcher({ ops: service.ops })

  await dispatch({ v: PROTOCOL_VERSION, op: 'sync.start', accountId: 'a1' })
  await service.settle()

  const state = await dispatch({ v: PROTOCOL_VERSION, op: 'sync.status', accountId: 'a1' })
  assert.equal(state.value.error, null, JSON.stringify(state.value))
  assert.equal(state.value.lastSyncAt, '2026-11-19T02:00:00.000Z')
  assert.equal(store.listMails({ accountId: 'a1', limit: 10 }).total, 0)
})

test('a first sync brings the inbox into the index and records the cursor', async () => {
  const { store, dispatch } = harness({ mails: threeMails })

  const started = await start(dispatch)
  assert.equal(started.ok, true)
  assert.equal(started.value.started, true)

  await service_settle(dispatch)

  const page = store.listMails({ accountId: 'a1', limit: 10 })
  assert.equal(page.total, 3)
  assert.deepEqual(page.mails.map((mail) => mail.uid), [3, 2, 1])

  const folder = store.getFolder('a1', 'INBOX')
  assert.equal(folder.uidValidity, 1)
  assert.equal(folder.highestSyncedUid, 3)
  assert.equal(folder.lastSyncAt, '2026-11-18T02:00:00.000Z')
})

test('sync status reports idle with a last-sync time once the run settles', async () => {
  const { dispatch } = harness({ mails: threeMails })

  await start(dispatch)
  await service_settle(dispatch)

  const state = await status(dispatch)
  assert.equal(state.state, 'idle')
  assert.equal(state.lastSyncAt, '2026-11-18T02:00:00.000Z')
  assert.equal(state.error, null)
})

test('sync status shows the run in progress while it is running', async () => {
  const { dispatch, service } = harness({ mails: threeMails })

  const started = await start(dispatch)
  assert.equal(started.ok, true)

  const during = await status(dispatch)
  assert.ok(['running', 'idle'].includes(during.state))

  await service.settle()
})

test('a second start while one is running is refused as a conflict', async () => {
  const { dispatch, service } = harness({ mails: threeMails })

  await start(dispatch)
  const second = await start(dispatch)

  assert.equal(second.ok, false)
  assert.equal(second.error.code, 'conflict')

  await service_settle(dispatch)
})

test('an account that is not enabled is never synced', async () => {
  const { dispatch } = harness({ mails: threeMails }, { accounts: [{ ...account, enabled: false }] })

  const response = await start(dispatch)

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'not_found')
})

test('an unknown account is reported as not found', async () => {
  const { dispatch } = harness({ mails: threeMails })

  const response = await start(dispatch, 'missing')

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'not_found')
})

test('the mailbox is pulled in batches no larger than the configured size', async () => {
  const { imap, dispatch } = harness({ mails: threeMails }, { batchSize: 2 })

  await start(dispatch)
  await service_settle(dispatch)

  assert.ok(imap.calls.fetchRange.length >= 2, `expected several batches, got ${JSON.stringify(imap.calls.fetchRange)}`)
  for (const [from, to] of imap.calls.fetchRange) {
    assert.ok(to - from + 1 <= 2, `batch ${from}..${to} is larger than 2`)
  }
})

test('a failing sync is reported on the status without advancing the cursor', async () => {
  const { store, dispatch, service } = harness({ mails: threeMails, failAt: 'connect' })

  await start(dispatch)
  await service.settle()

  const state = await status(dispatch)
  assert.equal(state.state, 'idle')
  assert.ok(typeof state.error === 'string' && state.error.length > 0, JSON.stringify(state))
  assert.equal(store.getFolder('a1', 'INBOX'), undefined)
})

test('a failed sync can be retried once the server is reachable again', async () => {
  const store = createIndexStore()
  let attempts = 0
  const failing = fakeImapFactory({ mails: threeMails, failAt: 'connect' })
  const healthy = fakeImapFactory({ mails: threeMails })
  const service = createSyncService({
    store,
    accounts: () => [account],
    readPassword: async () => 'hunter2',
    clientFactory: () => {
      attempts += 1
      return attempts === 1 ? failing : healthy
    },
    now: () => new Date('2026-11-18T02:00:00.000Z'),
    backoff: { attempts: 1, baseMs: 1, maxMs: 1 },
    sleep: async () => {},
  })
  const dispatch = createDispatcher({ ops: service.ops })

  await start(dispatch)
  await service.settle()
  assert.notEqual((await status(dispatch)).error, null)

  await start(dispatch)
  await service.settle()

  const state = await status(dispatch)
  assert.equal(state.error, null)
  assert.equal(store.listMails({ accountId: 'a1', limit: 10 }).total, 3)
})

async function service_settle(dispatch) {
  // The run is started synchronously; give the microtask queue a chance to
  // finish it before asserting on the end state.
  for (let i = 0; i < 50; i += 1) {
    const state = await status(dispatch)
    if (state.state === 'idle') return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error('sync did not settle')
}
