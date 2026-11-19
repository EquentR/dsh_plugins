import test from 'node:test'
import assert from 'node:assert/strict'

import { createSyncScheduler } from '../lib/scheduler.js'

/**
 * Periodic sync.
 *
 * The timer is injected, so this tests "which accounts does it ask for, and does
 * it stop" rather than "how long did we wait". An account that is already
 * running is skipped: the sync engine would refuse it as a conflict, and a
 * scheduler that keeps hammering a conflict is noise.
 */

function harness({ accounts = () => [{ id: 'a1', enabled: true }, { id: 'a2', enabled: false }], running = () => false } = {}) {
  const started = []
  const timers = []

  const scheduler = createSyncScheduler({
    accounts,
    isRunning: running,
    intervalMs: 1000,
    startSync: (accountId) => { started.push(accountId) },
    setInterval: (fn, ms) => {
      timers.push({ fn, ms })
      return timers.length
    },
    clearInterval: (handle) => { timers.splice(handle - 1, 1, null) },
  })

  return { scheduler, started, timers }
}

test('a tick starts a sync for every enabled account only', () => {
  const h = harness()

  h.scheduler.tick()

  assert.deepEqual(h.started, ['a1'], 'a disabled account must not be synced')
})

test('an account already syncing is skipped rather than colliding', () => {
  const h = harness({ running: (id) => id === 'a1' })

  h.scheduler.tick()

  assert.deepEqual(h.started, [])
})

test('start installs one interval and stop removes it', () => {
  const h = harness()

  h.scheduler.start()
  assert.equal(h.timers.length, 1)
  assert.equal(h.timers[0].ms, 1000)

  h.scheduler.stop()
  assert.equal(h.timers[0], null)
})

test('starting twice does not install two intervals', () => {
  const h = harness()

  h.scheduler.start()
  h.scheduler.start()

  assert.equal(h.timers.filter((entry) => entry !== null).length, 1)
})

test('a tick that throws in one account does not stop the others', () => {
  const started = []
  const scheduler = createSyncScheduler({
    accounts: () => [{ id: 'a1' }, { id: 'a2' }],
    isRunning: () => false,
    startSync: (id) => {
      if (id === 'a1') throw new Error('boom')
      started.push(id)
    },
    setInterval: () => 1,
    clearInterval: () => {},
  })

  scheduler.tick()

  assert.deepEqual(started, ['a2'])
})

test('the scheduler refuses to be built without its dependencies', () => {
  assert.throws(() => createSyncScheduler({}), /accounts/u)
  assert.throws(() => createSyncScheduler({ accounts: () => [] }), /startSync/u)
})
