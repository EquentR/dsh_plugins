import test from 'node:test'
import assert from 'node:assert/strict'

import { normalizeDeadline } from '../lib/deadline.js'

/** 2026-11-18 is a Wednesday. */
const NOW = new Date('2026-11-18T03:00:00.000Z')

function at(text, now = NOW) {
  return normalizeDeadline(text, { now })
}

test('"今天 18:00 前" resolves to today at 18:00', () => {
  assert.equal(at('今天 18:00 前'), '2026-11-18T18:00:00.000Z')
})

test('"明天 9:00" resolves to the following day', () => {
  assert.equal(at('明天 9:00'), '2026-11-19T09:00:00.000Z')
})

test('"本周五" resolves to the Friday of the current week', () => {
  assert.equal(at('本周五'), '2026-11-20T23:59:59.000Z')
})

test('"下周一" resolves to the Monday of the next week', () => {
  assert.equal(at('下周一'), '2026-11-23T23:59:59.000Z')
})

test('a bare month-day-time resolves against the current year', () => {
  assert.equal(at('11-25 18:00'), '2026-11-25T18:00:00.000Z')
})

test('a month-day that already passed rolls to next year', () => {
  assert.equal(at('01-25 18:00'), '2027-01-25T18:00:00.000Z')
})

test('a full ISO date is taken as written', () => {
  assert.equal(at('2026-12-01T09:30:00Z'), '2026-12-01T09:30:00.000Z')
})

test('"周五前" and "周五之前" both work', () => {
  assert.equal(at('周五前'), '2026-11-20T23:59:59.000Z')
  assert.equal(at('周五之前'), '2026-11-20T23:59:59.000Z')
})

test('an expression with no deadline yields null instead of guessing', () => {
  assert.equal(at('有空的时候'), null)
  assert.equal(at('尽快'), null)
  assert.equal(at(''), null)
  assert.equal(at(undefined), null)
})

test('a non-time number is not mistaken for a date', () => {
  assert.equal(at('第 3 季度汇报'), null)
})

test('the deadline is computed against the supplied timezone offset', () => {
  const shanghai = normalizeDeadline('今天 18:00 前', { now: NOW, timezoneOffsetMinutes: 480 })
  assert.equal(shanghai, '2026-11-18T10:00:00.000Z')
})

test('an overdue deadline is reported as overdue against now', () => {
  const result = normalizeDeadline('今天 01:00 前', { now: NOW })
  assert.equal(result, '2026-11-18T01:00:00.000Z')

  const { isOverdue } = { isOverdue: new Date(result) < NOW }
  assert.equal(isOverdue, true)
})
