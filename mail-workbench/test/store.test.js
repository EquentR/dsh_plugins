import test from 'node:test'
import assert from 'node:assert/strict'

import { createIndexStore } from '../lib/store.js'

function seed(store) {
  const mails = [
    { uid: 1, subject: '一月份的报表', from: { name: '李雷', address: 'lilei@corp.example' }, date: '2026-11-01T01:00:00.000Z', flags: [], snippet: '请查收一月份的报表' },
    { uid: 2, subject: '关于调薪的通知', from: { name: '韩梅梅', address: 'hanmeimei@corp.example' }, date: '2026-11-03T01:00:00.000Z', flags: ['\\Seen'], snippet: '本次调薪自十一月起生效' },
    { uid: 3, subject: '年终奖发放安排', from: { name: '王工', address: 'wang@corp.example' }, date: '2026-11-02T01:00:00.000Z', flags: [], snippet: '年终奖将于十二月发放', hasAttachments: true },
  ]
  return mails
}

test('mails come back newest first using the mail date', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))

  const page = store.listMails({ accountId: 'a1', limit: 10, offset: 0 })

  assert.deepEqual(page.mails.map((mail) => mail.uid), [2, 3, 1])
})

test('the same Message-ID in two folders is two mails, not one', async () => {
  const store = createIndexStore()
  const shared = { uid: 7, subject: '自己抄送自己', messageId: '<same@corp.example>', from: { address: 'me@corp.example' }, date: '2026-11-04T00:00:00.000Z' }

  await store.upsertMails('a1', 'INBOX', [shared])
  await store.upsertMails('a1', 'Sent', [{ ...shared }])

  const inbox = store.listMails({ accountId: 'a1', folder: 'INBOX', limit: 10 })
  const sent = store.listMails({ accountId: 'a1', folder: 'Sent', limit: 10 })

  assert.equal(inbox.mails.length, 1)
  assert.equal(sent.mails.length, 1)
})

test('the same uid is updated in place rather than duplicated', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', [{ uid: 5, subject: 'first', from: { address: 'a@b.c' }, date: '2026-11-01T00:00:00.000Z' }])
  await store.upsertMails('a1', 'INBOX', [{ uid: 5, subject: 'second', from: { address: 'a@b.c' }, date: '2026-11-01T00:00:00.000Z' }])

  const page = store.listMails({ accountId: 'a1', limit: 10 })
  assert.equal(page.total, 1)
  assert.equal(page.mails[0].subject, 'second')
})

test('paging does not repeat or skip a mail', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))

  const first = store.listMails({ accountId: 'a1', limit: 2, offset: 0 })
  const second = store.listMails({ accountId: 'a1', limit: 2, offset: 2 })

  const uids = [...first.mails, ...second.mails].map((mail) => mail.uid)
  assert.deepEqual(uids, [2, 3, 1])
  assert.equal(new Set(uids).size, 3)
})

test('a mail list row carries the flags and attachment hint the list renders', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))

  const page = store.listMails({ accountId: 'a1', limit: 10 })
  const byUid = Object.fromEntries(page.mails.map((mail) => [mail.uid, mail]))

  assert.equal(byUid[2].seen, true)
  assert.equal(byUid[1].seen, false)
  assert.equal(byUid[3].hasAttachments, true)
  assert.equal(byUid[1].fromAddress, 'lilei@corp.example')
  assert.equal(typeof byUid[1].snippet, 'string')
})

test('the list never carries the body', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', [{
    uid: 9,
    subject: 's',
    from: { address: 'a@b.c' },
    date: '2026-11-01T00:00:00.000Z',
    bodyText: 'SECRET BODY',
    snippet: 'visible fragment',
  }])

  const page = store.listMails({ accountId: 'a1', limit: 10 })

  assert.ok(!JSON.stringify(page).includes('SECRET BODY'))
})

test('chinese full text search finds a mail by a substring of its subject', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))

  const hits = store.listMails({ accountId: 'a1', search: '年终奖', limit: 10 })

  assert.deepEqual(hits.mails.map((mail) => mail.uid), [3])
})

test('search matches the sender address too', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))

  const hits = store.listMails({ accountId: 'a1', search: 'hanmeimei', limit: 10 })

  assert.deepEqual(hits.mails.map((mail) => mail.uid), [2])
})

test('an empty search returns everything rather than nothing', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))

  assert.equal(store.listMails({ accountId: 'a1', search: '   ', limit: 10 }).mails.length, 3)
})

test('unread and attachment filters combine', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))

  const unread = store.listMails({ accountId: 'a1', unreadOnly: true, limit: 10 })
  assert.deepEqual(unread.mails.map((mail) => mail.uid), [3, 1])

  const unreadWithAttachment = store.listMails({ accountId: 'a1', unreadOnly: true, hasAttachments: true, limit: 10 })
  assert.deepEqual(unreadWithAttachment.mails.map((mail) => mail.uid), [3])
})

test('the folder cursor round-trips', async () => {
  const store = createIndexStore()
  await store.upsertFolder('a1', {
    path: 'INBOX',
    name: 'INBOX',
    specialUse: 'inbox',
    uidValidity: 42,
    highestSyncedUid: 17,
    highestModseq: 900,
    lastSyncAt: '2026-11-18T00:00:00.000Z',
  })

  const folder = store.getFolder('a1', 'INBOX')

  assert.equal(folder.uidValidity, 42)
  assert.equal(folder.highestSyncedUid, 17)
  assert.equal(folder.highestModseq, 900)
  assert.equal(folder.lastSyncAt, '2026-11-18T00:00:00.000Z')
})

test('a UIDVALIDITY change drops the old rows for that folder', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', [{ uid: 1, subject: 'old', from: { address: 'a@b.c' }, date: '2026-11-01T00:00:00.000Z' }], { uidValidity: 1 })

  await store.resetFolder('a1', 'INBOX', 2)
  await store.upsertMails('a1', 'INBOX', [{ uid: 1, subject: 'new', from: { address: 'a@b.c' }, date: '2026-11-01T00:00:00.000Z' }], { uidValidity: 2 })

  const page = store.listMails({ accountId: 'a1', limit: 10 })
  assert.equal(page.total, 1)
  assert.equal(page.mails[0].subject, 'new')
})

test('a deleted uid disappears from the list', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))

  store.deleteMails('a1', 'INBOX', [2])

  const page = store.listMails({ accountId: 'a1', limit: 10 })
  assert.deepEqual(page.mails.map((mail) => mail.uid), [3, 1])
})

test('flags written by the reconciler are visible in the list', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))

  store.setFlags('a1', 'INBOX', 1, ['\\Seen'])

  const page = store.listMails({ accountId: 'a1', limit: 10 })
  const mail = page.mails.find((row) => row.uid === 1)
  assert.equal(mail.seen, true)
})

test('the unread count is available for the badge', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))

  assert.equal(store.countUnread('a1'), 2)

  store.setFlags('a1', 'INBOX', 1, ['\\Seen'])
  assert.equal(store.countUnread('a1'), 1)
})

test('deleting an account drops its mails and folders', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))
  await store.upsertFolder('a1', { path: 'INBOX', uidValidity: 1, highestSyncedUid: 3 })

  store.deleteAccount('a1')

  assert.equal(store.listMails({ accountId: 'a1', limit: 10 }).total, 0)
  assert.equal(store.getFolder('a1', 'INBOX'), undefined)
})

test('two accounts never see each other mails', async () => {
  const store = createIndexStore()
  await store.upsertMails('a1', 'INBOX', seed(store))
  await store.upsertMails('a2', 'INBOX', [{ uid: 1, subject: 'other account', from: { address: 'x@y.z' }, date: '2026-11-05T00:00:00.000Z' }])

  assert.equal(store.listMails({ accountId: 'a1', limit: 10 }).total, 3)
  assert.equal(store.listMails({ accountId: 'a2', limit: 10 }).total, 1)
})
