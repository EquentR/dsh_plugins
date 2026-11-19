import test from 'node:test'
import assert from 'node:assert/strict'

import { createPrivacyService } from '../lib/privacy.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'
import { memoryTable } from './helpers/memory-table.js'

function harness() {
  const table = memoryTable()
  const service = createPrivacyService({ table })
  const dispatch = createDispatcher({ ops: service.ops })
  return { table, service, dispatch }
}

const rules = {
  enabled: true,
  keywords: ['工资单', '调薪'],
  matchScope: 'both',
}

test('rules round-trip through the store', async () => {
  const { dispatch } = harness()

  const saved = await dispatch({ v: PROTOCOL_VERSION, op: 'privacy.put', rules })
  assert.equal(saved.ok, true)

  const read = await dispatch({ v: PROTOCOL_VERSION, op: 'privacy.get' })
  assert.equal(read.ok, true)
  assert.deepEqual(read.value.rules.keywords, ['工资单', '调薪'])
  assert.equal(read.value.rules.enabled, true)
  assert.equal(read.value.rules.matchScope, 'both')
})

test('a fresh install has rules disabled, so nothing is pre-selected', async () => {
  const { dispatch } = harness()

  const read = await dispatch({ v: PROTOCOL_VERSION, op: 'privacy.get' })

  assert.equal(read.value.rules.enabled, false)
  assert.deepEqual(read.value.rules.keywords, [])
})

test('keywords are trimmed and de-duplicated on save', async () => {
  const { dispatch } = harness()

  await dispatch({
    v: PROTOCOL_VERSION,
    op: 'privacy.put',
    rules: { ...rules, keywords: ['  工资单 ', '工资单', '调薪', '   '] },
  })

  const read = await dispatch({ v: PROTOCOL_VERSION, op: 'privacy.get' })
  assert.deepEqual(read.value.rules.keywords, ['工资单', '调薪'])
})

test('an unknown match scope is refused', async () => {
  const { dispatch } = harness()

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'privacy.put', rules: { ...rules, matchScope: 'everything' } })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
})

test('a null match scope is allowed, because it means "not chosen yet"', async () => {
  const { dispatch } = harness()

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'privacy.put', rules: { ...rules, matchScope: null } })

  assert.equal(response.ok, true)
})

test('more keywords than the limit are refused', async () => {
  const { dispatch } = harness()

  const response = await dispatch({
    v: PROTOCOL_VERSION,
    op: 'privacy.put',
    rules: { ...rules, keywords: Array.from({ length: 201 }, (_, index) => `k${index}`) },
  })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
})

test('a saved rule set survives a new service instance over the same store', async () => {
  const table = memoryTable()
  await createDispatcher({ ops: createPrivacyService({ table }).ops })
    ({ v: PROTOCOL_VERSION, op: 'privacy.put', rules })

  const read = await createDispatcher({ ops: createPrivacyService({ table }).ops })({ v: PROTOCOL_VERSION, op: 'privacy.get' })

  assert.deepEqual(read.value.rules.keywords, ['工资单', '调薪'])
})
