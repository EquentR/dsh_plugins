/**
 * Cross-mail todo list.
 *
 * Todos are local only. Nothing here touches IMAP, and nothing about completing
 * a todo reaches the mailbox — the plugin is read-only, and a checked checkbox
 * must never become a `STORE`.
 */

import { randomUUID } from 'node:crypto'

import { AppError, ERROR_CODES } from './errors.js'
import { normalizeDeadline, isOverdue } from './deadline.js'

const MAX_TEXT = 500

function badRequest(message) {
  return new AppError(ERROR_CODES.badRequest, message)
}

function normalizeMailId(mailId) {
  if (mailId === undefined || mailId === null) return null
  if (typeof mailId !== 'object') throw badRequest('mailId must be an object')
  const { accountId, folder, uid } = mailId
  if (typeof accountId !== 'string' || accountId === '') throw badRequest('mailId.accountId is required')
  if (typeof folder !== 'string' || folder === '') throw badRequest('mailId.folder is required')
  const parsed = Number(uid)
  if (!Number.isInteger(parsed)) throw badRequest('mailId.uid must be an integer')
  return { accountId, folder, uid: parsed }
}

function present(record, now) {
  return {
    id: record.id,
    text: record.text,
    done: record.done === true,
    origin: record.origin === 'manual' ? 'manual' : 'ai',
    mailId: record.mailId ?? null,
    dueIso: record.dueIso ?? null,
    duePhrase: record.duePhrase ?? null,
    overdue: record.done === true ? false : isOverdue(record.dueIso, now),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}

function sortTodos(todos) {
  return [...todos].sort((a, b) => {
    if (a.dueIso === null && b.dueIso === null) return a.createdAt.localeCompare(b.createdAt)
    if (a.dueIso === null) return 1
    if (b.dueIso === null) return -1
    return a.dueIso.localeCompare(b.dueIso)
  })
}

export function createTodoService({ table, now = () => new Date() } = {}) {
  if (!table) throw new TypeError('table is required')

  function load(id) {
    const record = table.get(id)
    if (record === undefined) throw new AppError(ERROR_CODES.notFound, 'no such todo')
    return record
  }

  function all() {
    const todos = []
    for (const [, record] of table.entries()) todos.push(record)
    return todos
  }

  async function create({ todo } = {}) {
    if (todo === null || typeof todo !== 'object') throw badRequest('todo must be an object')

    const text = typeof todo.text === 'string' ? todo.text.trim() : ''
    if (text === '') throw badRequest('todo text is required')
    if (text.length > MAX_TEXT) throw badRequest(`todo text must be at most ${MAX_TEXT} characters`)

    const duePhrase = typeof todo.duePhrase === 'string' && todo.duePhrase.trim() !== ''
      ? todo.duePhrase.trim()
      : null
    const dueIso = duePhrase === null
      ? (typeof todo.dueIso === 'string' ? todo.dueIso : null)
      : normalizeDeadline(duePhrase, { now: now() })

    const at = now().toISOString()
    const record = {
      id: randomUUID(),
      text,
      done: false,
      origin: todo.origin === 'manual' ? 'manual' : 'ai',
      mailId: normalizeMailId(todo.mailId),
      dueIso,
      duePhrase,
      createdAt: at,
      updatedAt: at,
    }

    await table.put(record.id, record)
    return { todo: present(record, now()) }
  }

  async function list() {
    const todos = sortTodos(all().map((record) => present(record, now())))
    const openCount = todos.filter((todo) => !todo.done).length
    return { todos, openCount }
  }

  async function patch({ id, done, text } = {}) {
    const record = load(id)
    const next = { ...record, updatedAt: now().toISOString() }

    if (done !== undefined) next.done = done === true
    if (text !== undefined) {
      const trimmed = typeof text === 'string' ? text.trim() : ''
      if (trimmed === '') throw badRequest('todo text cannot be empty')
      if (trimmed.length > MAX_TEXT) throw badRequest(`todo text must be at most ${MAX_TEXT} characters`)
      next.text = trimmed
    }

    await table.put(id, next)
    return { todo: present(next, now()) }
  }

  return {
    ops: {
      'todos.list': list,
      'todos.create': create,
      'todos.patch': patch,
    },
    countOpen: () => all().filter((record) => record.done !== true).length,
    countOverdue: () => all()
      .filter((record) => record.done !== true)
      .filter((record) => isOverdue(record.dueIso, now()))
      .length,
  }
}
