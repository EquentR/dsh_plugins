import test from 'node:test'
import assert from 'node:assert/strict'

import { createModelService, resolveModelRoute, readSavedRoute } from '../lib/model.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'
import { createAssetService } from '../lib/assets.js'
import { memoryTable } from './helpers/memory-table.js'

const defaultCtx = { get: () => ({ currentSelection: () => ({ provider: 'p1', model: 'm1' }) }) }

const llm = {
  listProviders: () => [{ id: 'p1', name: 'One' }, { id: 'p2', name: 'Two' }],
  listModels: async (provider) => (provider === 'p2' ? [{ id: 'big', name: 'Big' }] : [{ id: 'm1', name: 'M1' }]),
  resolveModelInfo: async (provider, model) => ({
    reasoning: model === 'big' ? { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' } : undefined,
  }),
}

function harness() {
  const table = memoryTable()
  const service = createModelService({ table, llm, effective: () => resolveModelRoute(defaultCtx, {}, readSavedRoute(table)) })
  const dispatch = createDispatcher({ ops: service.ops })
  const call = (op, payload = {}) => dispatch({ v: PROTOCOL_VERSION, op, ...payload })
  return { table, call }
}

test('a saved choice beats the patch override and the DSH default', () => {
  const saved = { provider: 'p2', model: 'big', reasoningEffort: 'high' }
  assert.deepEqual(resolveModelRoute(defaultCtx, { provider: 'pc', model: 'mc' }, saved), saved)
  assert.deepEqual(resolveModelRoute(defaultCtx, { provider: 'pc', model: 'mc' }), { provider: 'pc', model: 'mc' })
  assert.deepEqual(resolveModelRoute(defaultCtx, {}, { provider: 'p2' }), { provider: 'p1', model: 'm1' }, 'a half-saved choice is ignored')
})

test('with nothing saved the panel reports the default as in effect', async () => {
  const { call } = harness()
  const response = await call('model.get')

  assert.equal(response.ok, true)
  assert.equal(response.value.source, 'default')
  assert.deepEqual(response.value.effective, { provider: 'p1', model: 'm1' })
  assert.deepEqual(response.value.providers.map((entry) => entry.id), ['p1', 'p2'])
})

test('a model and a reasoning effort it offers are saved and take effect', async () => {
  const { call, table } = harness()

  const saved = await call('model.put', { provider: 'p2', model: 'big', reasoningEffort: 'high' })

  assert.equal(saved.ok, true)
  assert.deepEqual(saved.value.effective, { provider: 'p2', model: 'big', reasoningEffort: 'high' })
  assert.deepEqual(readSavedRoute(table), { provider: 'p2', model: 'big', reasoningEffort: 'high' })
})

test('an effort the model does not offer is refused', async () => {
  const { call } = harness()

  const refused = await call('model.put', { provider: 'p2', model: 'big', reasoningEffort: 'extreme' })
  assert.equal(refused.ok, false)
  assert.equal(refused.error.code, 'bad_request')

  const none = await call('model.put', { provider: 'p1', model: 'm1', reasoningEffort: 'high' })
  assert.equal(none.ok, false, 'a model with no efforts accepts none')
})

test('an unregistered provider is refused, and clearing restores the default', async () => {
  const { call } = harness()

  assert.equal((await call('model.put', { provider: 'nope', model: 'x' })).ok, false)

  await call('model.put', { provider: 'p2', model: 'big' })
  const cleared = await call('model.put', { clear: true })
  assert.deepEqual(cleared.value.effective, { provider: 'p1', model: 'm1' })
})

test('models and efforts are listed without calling a model', async () => {
  const { call } = harness()

  const models = await call('model.models', { provider: 'p2' })
  assert.deepEqual(models.value.models, [{ id: 'big', name: 'Big' }])

  const efforts = await call('model.efforts', { provider: 'p2', model: 'big' })
  assert.deepEqual(efforts.value.efforts.map((entry) => entry.id), ['low', 'high'])
  assert.equal(efforts.value.defaultEffort, 'low')
})

test('an image fetch that throws is reported with its cause, not as an internal failure', async () => {
  const assets = createAssetService({
    resolveHost: async () => ['93.184.216.34'],
    fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }) },
  })
  const dispatch = createDispatcher({ ops: assets.ops })

  const response = await dispatch({ v: PROTOCOL_VERSION, op: 'asset.fetch', url: 'https://img.example/a.png' })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'unavailable')
  assert.match(response.error.message, /ECONNREFUSED/u)
})
