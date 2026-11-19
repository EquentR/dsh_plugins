import test from 'node:test'
import assert from 'node:assert/strict'

import { createAnalyzeService, parseAnalysisJson } from '../lib/analyze.js'
import { createPrivacyService } from '../lib/privacy.js'
import { createIndexStore } from '../lib/store.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'
import { memoryTable } from './helpers/memory-table.js'
import { fakeLlm } from './helpers/fake-llm.js'

const account = { id: 'a1', label: '工作邮箱', address: 'someone@corp.example', aiEnabled: true, enabled: true }
const MAIL = { accountId: 'a1', folder: 'INBOX', uid: 7 }

const good = {
  summary: '对方通知你十一月起调薪。',
  replyHint: '确认收到并致谢。',
  todos: ['确认新的薪资标准'],
  questions: ['调薪幅度是多少？'],
}

function harness({ llm, bodyText = '本次调薪自十一月起生效。', readBody, maxInputChars } = {}) {
  const store = createIndexStore()
  store.upsertMails('a1', 'INBOX', [{
    uid: 7,
    subject: '关于调薪的通知',
    from: { name: '韩梅梅', address: 'hanmeimei@corp.example' },
    date: '2026-11-03T01:00:00.000Z',
    hasAttachments: true,
    snippet: '本次调薪自十一月起生效',
  }])

  const privacy = createPrivacyService({ table: memoryTable() })
  privacy.put({ rules: { enabled: true, keywords: ['无关词'], matchScope: 'both' } })

  const service = createAnalyzeService({
    store,
    privacy,
    accounts: () => [account],
    llm,
    readBody: readBody ?? (async () => ({ text: bodyText })),
    modelFor: () => ({ provider: 'test-provider', model: 'test-model' }),
    now: () => new Date('2026-11-18T03:00:00.000Z'),
    ...(maxInputChars === undefined ? {} : { maxInputChars }),
  })

  return { store, privacy, llm, service, dispatch: createDispatcher({ ops: service.ops }) }
}

function run(dispatch, extra = {}) {
  return dispatch({ v: PROTOCOL_VERSION, op: 'analyze.run', ...MAIL, selected: true, acknowledged: true, ...extra })
}

test('a model that answers with a fenced JSON block is understood', async () => {
  const llm = fakeLlm({ response: '```json\n' + JSON.stringify(good) + '\n```' })
  const h = harness({ llm })

  const response = await run(h.dispatch)

  assert.equal(response.ok, true)
  assert.equal(response.value.status, 'complete')
  assert.equal(llm.calls.length, 1)
})

test('an unusable answer is repaired once before anything is degraded', async () => {
  const llm = fakeLlm({ response: (options) => (options.system.includes('上次的回答') ? JSON.stringify(good) : '这不是 JSON') })
  const h = harness({ llm })

  const response = await run(h.dispatch)

  assert.equal(response.ok, true)
  assert.equal(response.value.status, 'repaired')
  assert.equal(llm.calls.length, 2)
})

test('when the repair also fails, the run degrades to per-section answers instead of erroring', async () => {
  const llm = fakeLlm({
    response: (options) => {
      if (options.system.includes('只包含一个字段')) {
        if (options.messages[0].content[0].text.includes('摘要')) return JSON.stringify({ summary: good.summary })
        if (options.messages[0].content[0].text.includes('回复建议')) return JSON.stringify({ replyHint: good.replyHint })
        return '还是不行'
      }
      return '不是 JSON'
    },
  })
  const h = harness({ llm })

  const response = await run(h.dispatch)

  assert.equal(response.ok, true)
  assert.equal(response.value.status, 'degraded')
  assert.equal(response.value.summary, good.summary)
  assert.equal(response.value.replyHint, good.replyHint)
})

test('a second run for the same mail is served from cache', async () => {
  const llm = fakeLlm({ response: JSON.stringify(good) })
  const h = harness({ llm })

  const first = await run(h.dispatch)
  const second = await run(h.dispatch)

  assert.equal(first.value.cached, false)
  assert.equal(second.value.cached, true)
  assert.equal(llm.calls.length, 1, 'a cached run must not spend quota')
  assert.equal(second.value.summary, good.summary)
})

test('asking again with force re-runs the model', async () => {
  const llm = fakeLlm({ response: JSON.stringify(good) })
  const h = harness({ llm })

  await run(h.dispatch)
  const forced = await run(h.dispatch, { force: true })

  assert.equal(forced.value.cached, false)
  assert.equal(llm.calls.length, 2)
})

test('a long body is truncated and the result says so', async () => {
  const llm = fakeLlm({ response: JSON.stringify(good) })
  const h = harness({ llm, bodyText: '甲'.repeat(500), maxInputChars: 100 })

  const response = await run(h.dispatch)

  assert.equal(response.value.truncated, true)
  const sent = llm.calls[0].messages[0].content[0].text
  assert.ok(sent.includes('内容已截断'), 'the model must be told the text was cut')
  assert.ok(sent.length < 500, `the request must be clipped, got ${sent.length} chars`)
})

test('the request carries no session id, so the mail never enters a session log', async () => {
  const llm = fakeLlm({ response: JSON.stringify(good) })
  const h = harness({ llm })

  await run(h.dispatch)

  assert.ok(!('sessionId' in llm.calls[0]), 'a session id would put the body into the session log')
})

test('attachments never reach the model', async () => {
  const llm = fakeLlm({ response: JSON.stringify(good) })
  const h = harness({
    llm,
    readBody: async () => ({ text: '正文', attachments: [{ name: '工资单.pdf', content: 'ATTACHMENT-BYTES' }] }),
  })

  await run(h.dispatch)

  assert.ok(!JSON.stringify(llm.calls[0]).includes('ATTACHMENT-BYTES'))
  assert.ok(!JSON.stringify(llm.calls[0]).includes('工资单.pdf'))
})

test('a quota failure is reported as a coded reason and does not poison the cache', async () => {
  const llm = fakeLlm({ error: Object.assign(new Error('rate limited'), { status: 429 }) })
  const h = harness({ llm })

  const response = await run(h.dispatch)

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'unavailable')
  assert.match(response.error.message, /quota/u)
  assert.equal(h.store.getAnalysis({ accountId: 'a1', folder: 'INBOX', uid: 7 }), undefined)
})

test('a blocked request and a timeout are reported as their own reasons', async () => {
  const blocked = harness({ llm: fakeLlm({ error: Object.assign(new Error('blocked by safety'), { status: 403 }) }) })
  assert.match((await run(blocked.dispatch)).error.message, /blocked/u)

  const timeout = harness({ llm: fakeLlm({ error: Object.assign(new Error('request timed out'), { code: 'ETIMEDOUT' }) }) })
  assert.match((await run(timeout.dispatch)).error.message, /timeout/u)
})

test('one mail failing does not stop another from being analysed', async () => {
  const llm = fakeLlm({
    response: (options) => {
      if (options.messages[0].content[0].text.includes('会失败的邮件')) {
        throw Object.assign(new Error('rate limited'), { status: 429 })
      }
      return JSON.stringify(good)
    },
  })
  const h = harness({ llm })
  h.store.upsertMails('a1', 'INBOX', [{
    uid: 8,
    subject: '会失败的邮件',
    from: { address: 'x@corp.example' },
    date: '2026-11-04T01:00:00.000Z',
    snippet: '无关内容',
  }])

  const failed = await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.run', accountId: 'a1', folder: 'INBOX', uid: 8, selected: true, acknowledged: true })
  const ok = await run(h.dispatch)

  assert.equal(failed.ok, false)
  assert.equal(ok.ok, true)
})

test('a failure is recorded in the audit trail', async () => {
  const llm = fakeLlm({ error: Object.assign(new Error('rate limited'), { status: 429 }) })
  const h = harness({ llm })

  await run(h.dispatch)

  const audit = await h.dispatch({ v: PROTOCOL_VERSION, op: 'audit.list', accountId: 'a1' })
  assert.equal(audit.value.entries[0].action, 'analyze-failed')
})

test('the json extractor accepts an object buried in prose and rejects nonsense', () => {
  assert.deepEqual(parseAnalysisJson('好的：{"summary":"s"} 以上'), { summary: 's' })
  assert.equal(parseAnalysisJson('完全没有 JSON'), null)
  assert.equal(parseAnalysisJson(''), null)
  assert.equal(parseAnalysisJson(null), null)
})

test('a model route without a provider is refused before the call', async () => {
  const store = createIndexStore()
  store.upsertMails('a1', 'INBOX', [{ uid: 7, subject: 's', from: { address: 'a@b.c' }, date: '2026-11-03T01:00:00.000Z' }])
  const privacy = createPrivacyService({ table: memoryTable() })
  await privacy.put({ rules: { enabled: true, keywords: ['不同'], matchScope: 'both' } })
  const llm = fakeLlm({ response: JSON.stringify(good) })
  const service = createAnalyzeService({
    store,
    privacy,
    accounts: () => [account],
    llm,
    readBody: async () => ({ text: '正文' }),
    modelFor: () => undefined,
  })
  const dispatch = createDispatcher({ ops: service.ops })

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'analyze.run', ...MAIL, selected: true, acknowledged: true })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
  assert.equal(llm.calls.length, 0)
})

test('analyze.get returns a stored analysis without calling the model', async () => {
  const llm = fakeLlm({ response: JSON.stringify(good) })
  const h = harness({ llm })

  const empty = await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.get', ...MAIL })
  assert.equal(empty.ok, true)
  assert.equal(empty.value.analysis, null)

  await run(h.dispatch)
  const callsAfterRun = llm.calls.length

  const stored = await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.get', ...MAIL })
  assert.equal(stored.value.analysis.summary, good.summary)
  assert.equal(llm.calls.length, callsAfterRun, 'reading must not spend quota')

  const missing = await h.dispatch({ v: PROTOCOL_VERSION, op: 'analyze.get', accountId: 'a1', folder: 'INBOX', uid: 999 })
  assert.equal(missing.ok, false)
})
