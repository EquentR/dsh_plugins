import test from 'node:test'
import assert from 'node:assert/strict'

import { createAnalyzeService } from '../lib/analyze.js'
import { createPrivacyService } from '../lib/privacy.js'
import { createIndexStore } from '../lib/store.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'
import { memoryTable } from './helpers/memory-table.js'
import { fakeLlm } from './helpers/fake-llm.js'

/**
 * The override seam.
 *
 * A mail the gate held must not be analysable by merely claiming it was
 * selected — that is what TASK-10 protects. But the user does get to change
 * their mind about their own mail, so there is exactly one explicit way to
 * proceed, and it leaves a record.
 */

const account = { id: 'a1', label: '工作邮箱', address: 'someone@corp.example', aiEnabled: true, enabled: true }
const MAIL = { accountId: 'a1', folder: 'INBOX', uid: 7 }
const good = JSON.stringify({ summary: 's', replyHint: 'r', todos: [], questions: [] })

function harness() {
  const store = createIndexStore()
  store.upsertMails('a1', 'INBOX', [{
    uid: 7,
    subject: '关于调薪的通知',
    from: { address: 'hanmeimei@corp.example' },
    date: '2026-11-03T01:00:00.000Z',
    snippet: '本次调薪自十一月起生效',
  }])

  const privacy = createPrivacyService({ table: memoryTable() })
  privacy.put({ rules: { enabled: true, keywords: ['调薪'], matchScope: 'both' } })

  const llm = fakeLlm({ response: good })
  const service = createAnalyzeService({
    store,
    privacy,
    accounts: () => [account],
    llm,
    readBody: async () => ({ text: '本次调薪自十一月起生效' }),
    modelFor: () => ({ provider: 'p', model: 'm' }),
    now: () => new Date('2026-11-18T03:00:00.000Z'),
  })

  return { store, privacy, llm, dispatch: createDispatcher({ ops: service.ops }) }
}

function run(dispatch, extra = {}) {
  return dispatch({ v: PROTOCOL_VERSION, op: 'analyze.run', ...MAIL, predicted: undefined, selected: true, acknowledged: true, ...extra })
}

test('a held mail is still refused when the caller only claims it was selected', async () => {
  const h = harness()

  const response = await run(h.dispatch)

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'gated')
  assert.equal(h.llm.calls.length, 0)
})

test('a held mail runs once the user explicitly overrides the gate', async () => {
  const h = harness()

  const response = await run(h.dispatch, { overridden: true })

  assert.equal(response.ok, true)
  assert.equal(response.value.summary, 's')
  assert.equal(h.llm.calls.length, 1)
})

test('the override is recorded in the audit trail as an override', async () => {
  const h = harness()

  await run(h.dispatch, { overridden: true })

  const audit = await h.dispatch({ v: PROTOCOL_VERSION, op: 'audit.list', accountId: 'a1' })
  const entry = audit.value.entries[0]

  assert.equal(entry.action, 'analyze-override')
  assert.equal(entry.uid, 7)
})

test('an override does not bypass the acknowledgement requirement', async () => {
  const h = harness()

  const response = await run(h.dispatch, { overridden: true, acknowledged: false })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
  assert.equal(h.llm.calls.length, 0)
})

test('an override does not resurrect an account with analysis turned off', async () => {
  const store = createIndexStore()
  store.upsertMails('a1', 'INBOX', [{ uid: 7, subject: 's', from: { address: 'a@b.c' }, date: '2026-11-03T01:00:00.000Z' }])
  const privacy = createPrivacyService({ table: memoryTable() })
  await privacy.put({ rules: { enabled: true, keywords: ['调薪'], matchScope: 'both' } })
  const llm = fakeLlm({ response: good })
  const service = createAnalyzeService({
    store,
    privacy,
    accounts: () => [{ ...account, aiEnabled: false }],
    llm,
    readBody: async () => ({ text: '本次调薪' }),
    modelFor: () => ({ provider: 'p', model: 'm' }),
  })
  const dispatch = createDispatcher({ ops: service.ops })

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'analyze.run', ...MAIL, selected: true, acknowledged: true, overridden: true })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'denied')
  assert.equal(llm.calls.length, 0)
})

test('a cleared mail does not need an override and is not marked as one', async () => {
  const store = createIndexStore()
  store.upsertMails('a1', 'INBOX', [{ uid: 7, subject: '周会', from: { address: 'a@b.c' }, date: '2026-11-03T01:00:00.000Z' }])
  const privacy = createPrivacyService({ table: memoryTable() })
  await privacy.put({ rules: { enabled: true, keywords: ['调薪'], matchScope: 'both' } })
  const llm = fakeLlm({ response: good })
  const service = createAnalyzeService({
    store,
    privacy,
    accounts: () => [account],
    llm,
    readBody: async () => ({ text: '下周三开会' }),
    modelFor: () => ({ provider: 'p', model: 'm' }),
  })
  const dispatch = createDispatcher({ ops: service.ops })

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'analyze.run', ...MAIL, selected: true, acknowledged: true })
  assert.equal(response.ok, true)

  const audit = await dispatch({ v: PROTOCOL_VERSION, op: 'audit.list', accountId: 'a1' })
  assert.equal(audit.value.entries[0].action, 'analyze')
})
