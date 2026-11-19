import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createPersistStore } from '../lib/persist.js'
import { createAccountService } from '../lib/accounts.js'
import { createPrivacyService } from '../lib/privacy.js'
import { createTodoService } from '../lib/todos.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'
import { fakeCredentials } from './helpers/fake-credentials.js'

/**
 * The durability seam: after a restart the plugin must still know its accounts,
 * its privacy rules and its todos. This is the behaviour the package README
 * promises, so it gets a test of its own rather than being implied by the
 * individual services.
 */

async function scratch() {
  const dir = await mkdtemp(join(tmpdir(), 'mw-wiring-'))
  return {
    dir,
    async open() {
      const accounts = createPersistStore({ path: join(dir, 'accounts.json') })
      const privacy = createPersistStore({ path: join(dir, 'privacy.json') })
      const todos = createPersistStore({ path: join(dir, 'todos.json') })
      const credentials = fakeCredentials()
      const services = {
        accounts: createAccountService({ table: accounts, credentials }),
        privacy: createPrivacyService({ table: privacy }),
        todos: createTodoService({ table: todos, now: () => new Date('2026-11-18T03:00:00.000Z') }),
        credentials,
      }
      const dispatch = createDispatcher({
        ops: { ...services.accounts.ops, ...services.privacy.ops, ...services.todos.ops },
      })
      return {
        ...services,
        dispatch,
        async close() {
          await Promise.all([accounts.close(), privacy.close(), todos.close()])
        },
      }
    },
    cleanup: () => rm(dir, { recursive: true, force: true }),
  }
}

const accountInput = {
  label: '工作邮箱',
  address: 'someone@corp.example',
  imapHost: 'mail.corp.example',
  imapPort: 993,
  smtpHost: 'smtp.corp.example',
  smtpPort: 587,
  username: 'CORP\\someone',
  usernameFormat: 'domain',
  security: 'system-ca',
}

test('an account saved before a restart is still listed after it', async () => {
  const { open, cleanup } = await scratch()
  try {
    const before = await open()
    const saved = await before.dispatch({
      v: PROTOCOL_VERSION,
      op: 'accounts.save',
      account: accountInput,
      password: 'hunter2',
    })
    assert.equal(saved.ok, true)
    await before.close()

    const after = await open()
    const listed = await after.dispatch({ v: PROTOCOL_VERSION, op: 'accounts.list' })
    assert.equal(listed.value.accounts.length, 1)
    assert.equal(listed.value.accounts[0].label, '工作邮箱')
    await after.close()
  } finally {
    await cleanup()
  }
})

test('privacy rules survive a restart, and a fresh install still starts disabled', async () => {
  const { open, cleanup } = await scratch()
  try {
    const before = await open()
    const fresh = await before.dispatch({ v: PROTOCOL_VERSION, op: 'privacy.get' })
    assert.equal(fresh.value.rules.enabled, false, 'a first run must not pre-select anything')

    await before.dispatch({
      v: PROTOCOL_VERSION,
      op: 'privacy.put',
      rules: { enabled: true, keywords: ['调薪'], matchScope: 'both' },
    })
    await before.close()

    const after = await open()
    const read = await after.dispatch({ v: PROTOCOL_VERSION, op: 'privacy.get' })
    assert.equal(read.value.rules.enabled, true)
    assert.deepEqual(read.value.rules.keywords, ['调薪'])
    await after.close()
  } finally {
    await cleanup()
  }
})

test('a todo created before a restart is still there after it', async () => {
  const { open, cleanup } = await scratch()
  try {
    const before = await open()
    const created = await before.dispatch({
      v: PROTOCOL_VERSION,
      op: 'todos.create',
      todo: { text: '确认新的薪资标准', duePhrase: '本周五' },
    })
    assert.equal(created.ok, true)
    await before.close()

    const after = await open()
    const listed = await after.dispatch({ v: PROTOCOL_VERSION, op: 'todos.list' })
    assert.equal(listed.value.todos.length, 1)
    assert.equal(listed.value.todos[0].text, '确认新的薪资标准')
    assert.equal(listed.value.todos[0].dueIso, '2026-11-20T23:59:59.000Z')
    await after.close()
  } finally {
    await cleanup()
  }
})

test('deleting an account before a restart does not come back after it', async () => {
  const { open, cleanup } = await scratch()
  try {
    const before = await open()
    const saved = await before.dispatch({
      v: PROTOCOL_VERSION,
      op: 'accounts.save',
      account: accountInput,
      password: 'hunter2',
    })
    const id = saved.value.account.id
    await before.dispatch({ v: PROTOCOL_VERSION, op: 'accounts.delete', id })
    await before.close()

    const after = await open()
    const listed = await after.dispatch({ v: PROTOCOL_VERSION, op: 'accounts.list' })
    assert.equal(listed.value.accounts.length, 0)
    await after.close()
  } finally {
    await cleanup()
  }
})
