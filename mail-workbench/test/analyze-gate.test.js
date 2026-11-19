import test from 'node:test'
import assert from 'node:assert/strict'

import { createAnalyzeService } from '../lib/analyze.js'
import { createPrivacyService } from '../lib/privacy.js'
import { createIndexStore } from '../lib/store.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'
import { memoryTable } from './helpers/memory-table.js'
import { fakeLlm } from './helpers/fake-llm.js'

const account = { id: 'a1', label: '工作邮箱', address: 'someone@corp.example', aiEnabled: true, enabled: true }
const MAIL = { accountId: 'a1', folder: 'INBOX', uid: 7 }

function harness({ rules, mailBody, bodyAvailable = true, llmResponse, llmError } = {}) {
  const store = createIndexStore()
  store.upsertMails('a1', 'INBOX', [{
    uid: 7,
    subject: '关于调薪的通知',
    from: { name: '韩梅梅', address: 'hanmeimei@corp.example' },
    date: '2026-11-03T01:00:00.000Z',
    snippet: '本次调薪自十一月起生效',
    hasAttachments: true,
  }])

  const privacy = createPrivacyService({ table: memoryTable() })
  if (rules !== undefined) privacy.readRules()

  const llm = fakeLlm({ response: llmResponse, error: llmError })
  const service = createAnalyzeService({
    store,
    privacy,
    accounts: () => [account],
    llm,
    readBody: async () => (bodyAvailable ? { text: mailBody ?? '本次调薪自十一月起生效，请确认。' } : undefined),
    modelFor: () => ({ provider: 'test-provider', model: 'test-model' }),
    now: () => new Date('2026-11-18T03:00:00.000Z'),
  })

  return { store, privacy, llm, service, dispatch: createDispatcher({ ops: service.ops }) }
}

function seedRules(privacy, overrides = {}) {
  return privacy.put({ rules: { enabled: true, keywords: ['调薪'], matchScope: 'both', ...overrides } })
}

const goodAnalysis = JSON.stringify({
  summary: '对方通知你十一月起调薪。',
  replyHint: '确认收到并致谢。',
  todos: ['确认新的薪资标准'],
  questions: ['调薪幅度是多少？'],
})

test('preview never calls the model', async () => {
  const h = harness({ rules: { enabled: true, keywords: ['调薪'], matchScope: 'both' } })
  await seedRules(h.privacy)

  const response = await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.preview', ...MAIL })

  assert.equal(response.ok, true)
  assert.equal(h.llm.calls.length, 0, 'preview must not spend quota')
})

test('preview reports the gate verdict and the fields that would be sent', async () => {
  const h = harness({ rules: { enabled: true, keywords: [], matchScope: 'both' } })
  await seedRules(h.privacy, { keywords: [] })

  const response = await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.preview', ...MAIL })

  const { gate } = response.value
  assert.equal(gate.state, 'unchecked')
  assert.equal(gate.defaultSelected, false)
  assert.equal(gate.reason, 'no-keywords')
  assert.deepEqual(gate.fields, ['subject', 'from', 'bodyText'])
})

test('preview holds a mail whose body matched a keyword', async () => {
  const h = harness({ rules: { enabled: true, keywords: ['调薪'], matchScope: 'both' } })
  await seedRules(h.privacy)

  const response = await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.preview', ...MAIL })

  assert.equal(response.value.gate.state, 'held')
  assert.deepEqual(response.value.gate.hits, ['调薪'])
  assert.equal(response.value.gate.defaultSelected, false)
})

test('preview shows the model and provider the run would use', async () => {
  const h = harness({ rules: { enabled: true, keywords: ['调薪'], matchScope: 'both' } })
  await seedRules(h.privacy)

  const response = await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.preview', ...MAIL })

  assert.deepEqual(response.value.route, { provider: 'test-provider', model: 'test-model' })
})

test('preview reports unchecked when the body cannot be fetched', async () => {
  const h = harness({ rules: { enabled: true, keywords: ['调薪'], matchScope: 'both' }, bodyAvailable: false })
  await seedRules(h.privacy)

  const response = await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.preview', ...MAIL })

  assert.equal(response.value.gate.state, 'unchecked')
  assert.equal(response.value.gate.reason, 'body-unavailable')
})

test('the host refuses a run the gate did not clear, even when the caller claims it did', async () => {
  const h = harness({ rules: { enabled: true, keywords: ['调薪'], matchScope: 'both' } })
  await seedRules(h.privacy)

  const response = await h.dispatch({
    v: PROTOCOL_VERSION,
    op: 'analyze.run',
    ...MAIL,
    selected: true,
    acknowledged: true,
  })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'gated')
  assert.equal(h.llm.calls.length, 0, 'a refused run must not reach the model')
})

test('a run without an explicit acknowledgement is refused even when the gate cleared', async () => {
  const h = harness({ rules: { enabled: true, keywords: ['无关词'], matchScope: 'both' } })
  await seedRules(h.privacy, { keywords: ['无关词'] })

  const response = await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.run', ...MAIL, selected: true })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
  assert.equal(h.llm.calls.length, 0)
})

test('an account with ai disabled refuses to analyze', async () => {
  const store = createIndexStore()
  store.upsertMails('a1', 'INBOX', [{ uid: 7, subject: 's', from: { address: 'a@b.c' }, date: '2026-11-03T01:00:00.000Z' }])
  const privacy = createPrivacyService({ table: memoryTable() })
  await privacy.put({ rules: { enabled: true, keywords: ['不同'], matchScope: 'both' } })
  const llm = fakeLlm({ response: goodAnalysis })
  const service = createAnalyzeService({
    store,
    privacy,
    accounts: () => [{ ...account, aiEnabled: false }],
    llm,
    readBody: async () => ({ text: '正文' }),
    modelFor: () => ({ provider: 'p', model: 'm' }),
  })
  const dispatch = createDispatcher({ ops: service.ops })

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'analyze.run', ...MAIL, selected: true, acknowledged: true })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'denied')
  assert.equal(llm.calls.length, 0)
})

test('a cleared and acknowledged run returns the four parts', async () => {
  const h = harness({ rules: { enabled: true, keywords: ['无关词'], matchScope: 'both' }, llmResponse: goodAnalysis })
  await seedRules(h.privacy, { keywords: ['无关词'] })

  const response = await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.run', ...MAIL, selected: true, acknowledged: true })

  assert.equal(response.ok, true)
  assert.equal(response.value.summary, '对方通知你十一月起调薪。')
  assert.equal(response.value.replyHint, '确认收到并致谢。')
  assert.deepEqual(response.value.todos, ['确认新的薪资标准'])
  assert.deepEqual(response.value.questions, ['调薪幅度是多少？'])
})

test('the run writes an audit record naming the fields that were sent', async () => {
  const h = harness({ rules: { enabled: true, keywords: ['无关词'], matchScope: 'both' }, llmResponse: goodAnalysis })
  await seedRules(h.privacy, { keywords: ['无关词'] })

  await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.run', ...MAIL, selected: true, acknowledged: true })

  const response = await h.dispatch({ v: PROTOCOL_VERSION, op: 'audit.list', accountId: 'a1' })
  assert.equal(response.ok, true)
  assert.equal(response.value.entries.length, 1)

  const entry = response.value.entries[0]
  assert.equal(entry.action, 'analyze')
  assert.equal(entry.uid, 7)
  assert.deepEqual(entry.fields, ['subject', 'from', 'bodyText'])
  assert.equal(entry.model, 'test-model')
  assert.equal(entry.route, 'test-provider')
})
