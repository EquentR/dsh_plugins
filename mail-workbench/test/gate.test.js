import test from 'node:test'
import assert from 'node:assert/strict'

import { evaluateGate, matchesKeyword, GATE_STATE } from '../lib/gate.js'

const rules = {
  enabled: true,
  keywords: ['工资单', '调薪', '年终奖', '奖金'],
  matchScope: 'both',
}

const clearMail = {
  id: 'm1',
  subject: '周会纪要',
  bodyText: '下周三上午十点开会，请准时。',
  bodyAvailable: true,
}

test('a mail that misses every active keyword is cleared by default', () => {
  const result = evaluateGate({ mail: clearMail, rules })

  assert.equal(result.state, GATE_STATE.cleared)
  assert.equal(result.defaultSelected, true)
})

test('a mail matching a keyword in the subject is held by default', () => {
  const result = evaluateGate({
    mail: { ...clearMail, subject: '关于调薪的通知' },
    rules,
  })

  assert.equal(result.state, GATE_STATE.held)
  assert.equal(result.defaultSelected, false)
  assert.equal(result.reason, 'keyword')
  assert.deepEqual(result.hits, ['调薪'])
})

test('a mail matching a keyword in the body is held by default', () => {
  const result = evaluateGate({
    mail: { ...clearMail, bodyText: '本月年终奖发放安排如下。' },
    rules,
  })

  assert.equal(result.state, GATE_STATE.held)
  assert.deepEqual(result.hits, ['年终奖'])
})

test('a mail whose body was never fetched counts as unchecked and is not selected', () => {
  const result = evaluateGate({
    mail: { ...clearMail, bodyAvailable: false },
    rules,
  })

  assert.equal(result.state, GATE_STATE.unchecked)
  assert.equal(result.defaultSelected, false)
  assert.equal(result.reason, 'body-unavailable')
})

test('disabled rules make every mail unchecked, never cleared', () => {
  const result = evaluateGate({ mail: clearMail, rules: { ...rules, enabled: false } })

  assert.equal(result.state, GATE_STATE.unchecked)
  assert.equal(result.defaultSelected, false)
  assert.equal(result.reason, 'rules-disabled')
})

test('no active keywords makes every mail unchecked', () => {
  const result = evaluateGate({ mail: clearMail, rules: { ...rules, keywords: [] } })

  assert.equal(result.state, GATE_STATE.unchecked)
  assert.equal(result.defaultSelected, false)
  assert.equal(result.reason, 'no-keywords')
})

test('an unset match scope makes every mail unchecked', () => {
  const result = evaluateGate({ mail: clearMail, rules: { ...rules, matchScope: null } })

  assert.equal(result.state, GATE_STATE.unchecked)
  assert.equal(result.defaultSelected, false)
  assert.equal(result.reason, 'no-scope')
})

test('a failing check makes the mail unchecked rather than cleared', () => {
  const result = evaluateGate({ mail: clearMail, rules, checkFailed: true })

  assert.equal(result.state, GATE_STATE.unchecked)
  assert.equal(result.defaultSelected, false)
  assert.equal(result.reason, 'check-failed')
})

test('subject-only scope ignores body hits and body-only scope ignores subject hits', () => {
  const subjectOnly = evaluateGate({
    mail: { ...clearMail, subject: '奖金方案', bodyText: '无关内容' },
    rules: { ...rules, matchScope: 'subject' },
  })
  assert.equal(subjectOnly.state, GATE_STATE.held)

  const bodyHit = evaluateGate({
    mail: { ...clearMail, subject: '无关', bodyText: '奖金方案' },
    rules: { ...rules, matchScope: 'subject' },
  })
  assert.equal(bodyHit.state, GATE_STATE.cleared)
})

test('keyword matching is case-insensitive and ignores surrounding whitespace', () => {
  const result = evaluateGate({
    mail: { ...clearMail, subject: '  The BONUS plan  ' },
    rules: { ...rules, keywords: ['  bonus  '] },
  })

  assert.equal(result.state, GATE_STATE.held)
  assert.deepEqual(result.hits, ['bonus'])
})

test('an empty keyword after trimming does not match everything', () => {
  assert.equal(matchesKeyword('任何内容', ''), false)
  assert.equal(matchesKeyword('任何内容', '   '), false)
})

test('the gate reports which fields would be sent so the dialog can show them', () => {
  const result = evaluateGate({ mail: clearMail, rules })

  assert.deepEqual(result.fields, ['subject', 'from', 'bodyText'])
})

test('the gate never mutates the rules it was given', () => {
  const frozen = Object.freeze({ ...rules, keywords: Object.freeze([...rules.keywords]) })

  evaluateGate({ mail: clearMail, rules: frozen })

  assert.deepEqual(frozen.keywords, ['工资单', '调薪', '年终奖', '奖金'])
})
