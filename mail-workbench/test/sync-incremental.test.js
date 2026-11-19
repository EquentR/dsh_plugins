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

function mail(uid, extra = {}) {
  return {
    uid,
    subject: `邮件 ${uid}`,
    from: { name: '某人', address: 'someone@corp.example' },
    date: `2026-11-${String(Math.min(uid, 28)).padStart(2, '0')}T01:00:00.000Z`,
    flags: [],
    ...extra,
  }
}

/** A server whose mailbox content can be changed between syncs. */
function mutableServer(initial, { capabilities = [], uidValidity = 1 } = {}) {
  const state = { mails: [...initial], uidValidity, highestModseq: 100 }
  const client = fakeImapFactory({ mails: state.mails, capabilities, uidValidity })
  client.calls = { connect: 0, login: 0, select: [], fetchRange: [], fetchFlags: 0, listUids: 0 }
  client.capabilities = new Set(capabilities)

  client.status = async () => ({
    path: 'INBOX',
    uidValidity: state.uidValidity,
    uidNext: state.mails.length === 0 ? 1 : Math.max(...state.mails.map((entry) => entry.uid)) + 1,
    highestModseq: capabilities.includes('CONDSTORE') ? state.highestModseq : null,
    exists: state.mails.length,
  })
  client.fetchRange = async (from, to) => {
    client.calls.fetchRange.push([from, to])
    return state.mails.filter((entry) => entry.uid >= from && entry.uid <= to)
  }
  client.fetchFlags = async () => {
    client.calls.fetchFlags += 1
    return state.mails.map((entry) => ({ uid: entry.uid, flags: entry.flags ?? [] }))
  }
  client.listUids = async () => {
    client.calls.listUids += 1
    return state.mails.map((entry) => entry.uid)
  }
  client.changedSinceCount = 0
  client.fetchFlagsChangedSince = async (modseq) => {
    client.changedSinceCount += 1
    client.lastModseq = modseq
    return state.mails
      .filter((entry) => (entry.flags ?? []).length > 0 || entry.uid % 2 === 0)
      .map((entry) => ({ uid: entry.uid, flags: entry.flags ?? [] }))
  }

  return { state, client }
}

function harness(server, { batchSize = 50 } = {}) {
  const store = createIndexStore()
  const service = createSyncService({
    store,
    accounts: () => [account],
    readPassword: async () => 'hunter2',
    clientFactory: () => server.client,
    batchSize,
    now: () => new Date('2026-11-18T02:00:00.000Z'),
  })
  const dispatch = createDispatcher({ ops: service.ops })
  return { store, service, dispatch }
}

async function sync(harnessRef) {
  await harnessRef.dispatch({ v: PROTOCOL_VERSION, op: 'sync.start', accountId: 'a1' })
  await harnessRef.service.settle()
}

test('the second sync pulls only the mail that arrived since the first', async () => {
  const server = mutableServer([mail(1), mail(2)])
  const h = harness(server)

  await sync(h)
  assert.equal(h.store.listMails({ accountId: 'a1', limit: 10 }).total, 2)

  server.state.mails.push(mail(3))
  server.client.calls.fetchRange.length = 0
  await sync(h)

  const fetched = server.client.calls.fetchRange.flatMap(([from, to]) => [from, to])
  assert.ok(!fetched.includes(1), `must not refetch uid 1, got ${JSON.stringify(server.client.calls.fetchRange)}`)
  assert.equal(h.store.listMails({ accountId: 'a1', limit: 10 }).total, 3)
})

test('a flag changed on the server shows up in the local index after a cycle', async () => {
  const server = mutableServer([mail(1), mail(2)])
  const h = harness(server)

  await sync(h)
  assert.equal(h.store.getMail({ accountId: 'a1', folder: 'INBOX', uid: 2 }).seen, false)

  server.state.mails = server.state.mails.map((entry) => (entry.uid === 2 ? { ...entry, flags: ['\\Seen'] } : entry))
  await sync(h)

  assert.equal(h.store.getMail({ accountId: 'a1', folder: 'INBOX', uid: 2 }).seen, true)
})

test('a mail deleted on the server disappears locally after a cycle', async () => {
  const server = mutableServer([mail(1), mail(2), mail(3)])
  const h = harness(server)

  await sync(h)
  assert.equal(h.store.listMails({ accountId: 'a1', limit: 10 }).total, 3)

  server.state.mails = server.state.mails.filter((entry) => entry.uid !== 2)
  await sync(h)

  const remaining = h.store.listMails({ accountId: 'a1', limit: 10 }).mails.map((entry) => entry.uid)
  assert.deepEqual(remaining.sort(), [1, 3])
  assert.equal(h.store.getMail({ accountId: 'a1', folder: 'INBOX', uid: 2 }), undefined)
})

test('a UIDVALIDITY change rebuilds the folder instead of duplicating it', async () => {
  const server = mutableServer([mail(1), mail(2)])
  const h = harness(server)

  await sync(h)

  server.state.uidValidity = 2
  server.state.mails = [mail(1, { subject: '重建后的第一封' }), mail(2)]
  await sync(h)

  const page = h.store.listMails({ accountId: 'a1', limit: 10 })
  assert.equal(page.total, 2, 'a rebuild must not leave the old rows behind')
  assert.equal(h.store.getFolder('a1', 'INBOX').uidValidity, 2)
  assert.equal(page.mails.find((entry) => entry.uid === 1).subject, '重建后的第一封')
})

test('when the server advertises CONDSTORE the incremental flag branch is used', async () => {
  const server = mutableServer([mail(1), mail(2)], { capabilities: ['CONDSTORE'] })
  const h = harness(server)

  await sync(h)
  server.state.highestModseq = 200
  await sync(h)

  assert.ok(server.client.changedSinceCount >= 1, 'the modseq branch was not taken')
  assert.equal(server.client.lastModseq, 100)
})

test('when the server does not advertise CONDSTORE the reconciler compares the full window', async () => {
  const server = mutableServer([mail(1), mail(2)])
  const h = harness(server)

  await sync(h)
  server.state.mails = [mail(1), mail(2), mail(3)]
  await sync(h)

  assert.ok(server.client.calls.listUids >= 1, 'the periodic reconciliation branch was not taken')
  assert.equal(h.store.listMails({ accountId: 'a1', limit: 10 }).total, 3)
})

test('a malformed mail does not abort the whole cycle', async () => {
  const server = mutableServer([mail(1), { ...mail(2), date: undefined, from: undefined }])
  const h = harness(server)

  await sync(h)

  assert.ok(h.store.listMails({ accountId: 'a1', limit: 10 }).total >= 1)
  assert.equal((await status(h)).error, null)
})

test('a connection dropped mid-cycle leaves a readable error and keeps what it already indexed', async () => {
  const server = mutableServer([mail(1), mail(2), mail(3)])
  const h = harness(server)

  await sync(h)
  server.client.fetchRange = async () => {
    throw Object.assign(new Error('socket closed'), { code: 'ECONNRESET' })
  }
  server.state.mails.push(mail(4), mail(5))
  await sync(h)

  const state = await status(h)
  assert.ok(typeof state.error === 'string' && state.error.length > 0)
  assert.equal(h.store.listMails({ accountId: 'a1', limit: 10 }).total >= 3, true)
})

async function status(h) {
  const response = await h.dispatch({ v: PROTOCOL_VERSION, op: 'sync.status', accountId: 'a1' })
  assert.equal(response.ok, true)
  return response.value
}
