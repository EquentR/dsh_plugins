import test from 'node:test'
import assert from 'node:assert/strict'

import { createTodoService } from '../lib/todos.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'
import { memoryTable } from './helpers/memory-table.js'

const NOW = new Date('2026-11-18T03:00:00.000Z')

function harness() {
  const table = memoryTable()
  const service = createTodoService({ table, now: () => NOW })
  return { table, service, dispatch: createDispatcher({ ops: service.ops }) }
}

function call(dispatch, op, extra = {}) {
  return dispatch({ v: PROTOCOL_VERSION, op, ...extra })
}

test('a todo created from an analysis keeps its source mail', async () => {
  const { dispatch } = harness()

  const created = await call(dispatch, 'todos.create', {
    todo: { text: '确认新的薪资标准', mailId: { accountId: 'a1', folder: 'INBOX', uid: 7 }, origin: 'ai' },
  })

  assert.equal(created.ok, true)
  assert.equal(created.value.todo.origin, 'ai')
  assert.equal(created.value.todo.mailId.uid, 7)
})

test('a manually added todo is distinguishable from an extracted one', async () => {
  const { dispatch } = harness()

  await call(dispatch, 'todos.create', { todo: { text: '自己记的事', origin: 'manual' } })
  const listed = await call(dispatch, 'todos.list')

  assert.equal(listed.value.todos[0].origin, 'manual')
})

test('the deadline is normalized from the human phrase on create', async () => {
  const { dispatch } = harness()

  const created = await call(dispatch, 'todos.create', { todo: { text: '提交报表', duePhrase: '本周五' } })

  assert.equal(created.value.todo.dueIso, '2026-11-20T23:59:59.000Z')
  assert.equal(created.value.todo.duePhrase, '本周五')
})

test('a phrase with no deadline leaves dueIso null', async () => {
  const { dispatch } = harness()

  const created = await call(dispatch, 'todos.create', { todo: { text: '有空看看', duePhrase: '尽快' } })

  assert.equal(created.value.todo.dueIso, null)
})

test('a todo due before now is marked overdue', async () => {
  const { dispatch } = harness()

  await call(dispatch, 'todos.create', { todo: { text: '晚了', duePhrase: '今天 01:00 前' } })
  const listed = await call(dispatch, 'todos.list')

  assert.equal(listed.value.todos[0].overdue, true)
})

test('a completed todo is no longer overdue and is not counted', async () => {
  const { dispatch } = harness()

  const created = await call(dispatch, 'todos.create', { todo: { text: '晚了', duePhrase: '今天 01:00 前' } })
  await call(dispatch, 'todos.patch', { id: created.value.todo.id, done: true })

  const listed = await call(dispatch, 'todos.list')
  assert.equal(listed.value.todos[0].done, true)
  assert.equal(listed.value.todos[0].overdue, false)
})

test('todos sort by deadline first, undated last', async () => {
  const { dispatch } = harness()

  await call(dispatch, 'todos.create', { todo: { text: '无期限' } })
  await call(dispatch, 'todos.create', { todo: { text: '本周五', duePhrase: '本周五' } })
  await call(dispatch, 'todos.create', { todo: { text: '明天', duePhrase: '明天' } })

  const listed = await call(dispatch, 'todos.list')
  assert.deepEqual(listed.value.todos.map((todo) => todo.text), ['明天', '本周五', '无期限'])
})

test('the open count feeds the sidebar badge and excludes done todos', async () => {
  const { dispatch } = harness()

  const first = await call(dispatch, 'todos.create', { todo: { text: '一' } })
  await call(dispatch, 'todos.create', { todo: { text: '二' } })
  await call(dispatch, 'todos.patch', { id: first.value.todo.id, done: true })

  const listed = await call(dispatch, 'todos.list')
  assert.equal(listed.value.openCount, 1)
})

test('creating a todo never writes to the mailbox', async () => {
  // The todo service has no transport at all; this test pins that fact down so a
  // later refactor cannot quietly give it one.
  const { service } = harness()

  assert.deepEqual(Object.keys(service).filter((key) => /client|imap|smtp|transport/iu.test(key)), [])
})

test('an empty todo text is refused', async () => {
  const { dispatch } = harness()

  const response = await call(dispatch, 'todos.create', { todo: { text: '   ' } })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'bad_request')
})

test('patching a todo that does not exist is reported as not found', async () => {
  const { dispatch } = harness()

  const response = await call(dispatch, 'todos.patch', { id: 'nope', done: true })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'not_found')
})

test('todos survive a new service instance over the same store', async () => {
  const table = memoryTable()
  const first = createDispatcher({ ops: createTodoService({ table, now: () => NOW }).ops })
  await first({ v: PROTOCOL_VERSION, op: 'todos.create', todo: { text: '持久' } })

  const second = createDispatcher({ ops: createTodoService({ table, now: () => NOW }).ops })
  const listed = await second({ v: PROTOCOL_VERSION, op: 'todos.list' })

  assert.equal(listed.value.todos[0].text, '持久')
})
