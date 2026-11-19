import test from 'node:test'
import assert from 'node:assert/strict'

import { createSyncService } from '../lib/sync.js'
import { createIndexStore } from '../lib/store.js'
import { fakeImapFactory } from './helpers/fake-imap.js'

/**
 * Retry with backoff.
 *
 * A mailbox on a laptop that just woke up, or behind a VPN that is still
 * connecting, fails the first attempt for reasons that clear by themselves. The
 * engine retries a bounded number of times with a growing delay, and reports how
 * many attempts it made — it does not retry forever and it does not hide the
 * failure.
 */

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

function harness({ failures, backoff = { attempts: 3, baseMs: 10, maxMs: 40 } }) {
  const store = createIndexStore()
  let attempt = 0
  const sleeps = []

  const service = createSyncService({
    store,
    accounts: () => [account],
    readPassword: async () => 'hunter2',
    clientFactory: () => {
      attempt += 1
      const shouldFail = attempt <= failures
      return fakeImapFactory({
        mails: [{ uid: 1, subject: '一', from: { address: 'a@b.c' }, date: '2026-11-01T00:00:00.000Z' }],
        ...(shouldFail ? { failAt: 'connect' } : {}),
      })
    },
    now: () => new Date('2026-11-18T02:00:00.000Z'),
    backoff,
    sleep: async (ms) => { sleeps.push(ms) },
  })

  return { store, service, sleeps, attempts: () => attempt }
}

test('a transient connection failure is retried and then succeeds', async () => {
  const h = harness({ failures: 2 })

  await h.service.ops['sync.start']({ accountId: 'a1' })
  await h.service.settle()

  assert.equal(h.attempts(), 3)
  assert.equal(h.store.listMails({ accountId: 'a1', limit: 10 }).total, 1)
  const state = await h.service.ops['sync.status']({ accountId: 'a1' })
  assert.equal(state.error, null)
})

test('the delay grows between attempts and stays under the cap', async () => {
  const h = harness({ failures: 2, backoff: { attempts: 3, baseMs: 10, maxMs: 25 } })

  await h.service.ops['sync.start']({ accountId: 'a1' })
  await h.service.settle()

  assert.deepEqual(h.sleeps, [10, 20])
  assert.ok(h.sleeps.every((ms) => ms <= 25))
})

test('retries stop at the attempt limit and the failure is reported', async () => {
  const h = harness({ failures: 99, backoff: { attempts: 3, baseMs: 5, maxMs: 20 } })

  await h.service.ops['sync.start']({ accountId: 'a1' })
  await h.service.settle()

  assert.equal(h.attempts(), 3, 'it must stop, not retry forever')
  assert.notEqual(h.service.ops['sync.status']({ accountId: 'a1' }).error, null)
  assert.equal(h.store.listMails({ accountId: 'a1', limit: 10 }).total, 0)
})

test('a rejected login is not retried, because the password will not change by itself', async () => {
  const store = createIndexStore()
  let attempt = 0
  const service = createSyncService({
    store,
    accounts: () => [account],
    readPassword: async () => 'wrong',
    clientFactory: () => {
      attempt += 1
      return fakeImapFactory({ mails: [], failAt: 'login' })
    },
    backoff: { attempts: 3, baseMs: 5, maxMs: 20 },
    sleep: async () => {},
  })

  await service.ops['sync.start']({ accountId: 'a1' })
  await service.settle()

  assert.equal(attempt, 1, 'a credential failure is terminal for this run')
})
