import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createPersistStore } from '../lib/persist.js'

async function scratch() {
  const dir = await mkdtemp(join(tmpdir(), 'mw-persist-'))
  return { dir, path: join(dir, 'config.json'), cleanup: () => rm(dir, { recursive: true, force: true }) }
}

test('a value written by one instance is readable by the next one', async () => {
  const { path, cleanup } = await scratch()
  try {
    const first = createPersistStore({ path })
    await first.put('a1', { id: 'a1', label: '工作邮箱' })
    await first.close()

    const second = createPersistStore({ path })
    assert.deepEqual(second.get('a1'), { id: 'a1', label: '工作邮箱' })
    await second.close()
  } finally {
    await cleanup()
  }
})

test('entries and size reflect what was persisted', async () => {
  const { path, cleanup } = await scratch()
  try {
    const store = createPersistStore({ path })
    await store.put('a', { n: 1 })
    await store.put('b', { n: 2 })

    assert.equal(store.size, 2)
    assert.deepEqual([...store.entries()].map(([key]) => key).sort(), ['a', 'b'])
    await store.close()
  } finally {
    await cleanup()
  }
})

test('a deleted key does not come back after reopening', async () => {
  const { path, cleanup } = await scratch()
  try {
    const store = createPersistStore({ path })
    await store.put('a', { n: 1 })
    await store.delete('a')
    await store.close()

    const reopened = createPersistStore({ path })
    assert.equal(reopened.get('a'), undefined)
    assert.equal(reopened.size, 0)
    await reopened.close()
  } finally {
    await cleanup()
  }
})

test('an unreadable file opens as empty rather than refusing to start', async () => {
  const { path, cleanup } = await scratch()
  try {
    await writeFile(path, '{ this is not json', 'utf8')

    const store = createPersistStore({ path })
    assert.equal(store.size, 0)
    await store.put('a', { n: 1 })
    assert.deepEqual(store.get('a'), { n: 1 })
    await store.close()
  } finally {
    await cleanup()
  }
})

test('a corrupt file is kept aside instead of being silently overwritten', async () => {
  const { path, dir, cleanup } = await scratch()
  try {
    await writeFile(path, 'not json at all', 'utf8')

    const store = createPersistStore({ path })
    await store.put('a', { n: 1 })
    await store.close()

    const kept = await readFile(join(dir, 'config.json.corrupt'), 'utf8')
    assert.equal(kept, 'not json at all')
  } finally {
    await cleanup()
  }
})

test('the file is valid json with a version, so a future shape can migrate', async () => {
  const { path, cleanup } = await scratch()
  try {
    const store = createPersistStore({ path })
    await store.put('a', { n: 1 })
    await store.close()

    const parsed = JSON.parse(await readFile(path, 'utf8'))
    assert.equal(typeof parsed.version, 'number')
    assert.deepEqual(parsed.rows.a, { n: 1 })
  } finally {
    await cleanup()
  }
})

test('a file from an unknown future version is refused rather than misread', async () => {
  const { path, cleanup } = await scratch()
  try {
    await writeFile(path, JSON.stringify({ version: 999, rows: { a: { n: 1 } } }), 'utf8')

    const store = createPersistStore({ path })
    assert.equal(store.size, 0)
    await store.close()
  } finally {
    await cleanup()
  }
})

test('the store refuses to be built without a path', () => {
  assert.throws(() => createPersistStore({}), /path/u)
})
