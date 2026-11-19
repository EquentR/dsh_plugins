import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'

import { resolveIndexPath, resolvePluginDataDir } from '../lib/paths.js'

test('a configured path wins over everything', () => {
  const resolved = resolveIndexPath({ configured: 'C:\\data\\mail.db' })
  assert.equal(resolved, 'C:\\data\\mail.db')
})

test('without a config the index lives under the DSH home, not in memory', () => {
  const resolved = resolveIndexPath({ dshHome: 'C:\\Users\\someone\\.dsh' })

  assert.equal(resolved, join('C:\\Users\\someone\\.dsh', 'plugins', 'mail-workbench', 'index.db'))
  assert.notEqual(resolved, ':memory:')
})

test('the plugin data dir is derived from the DSH home', () => {
  assert.equal(
    resolvePluginDataDir({ dshHome: '/home/someone/.dsh' }),
    join('/home/someone/.dsh', 'plugins', 'mail-workbench'),
  )
})

test('a missing DSH home is an error rather than a silent in-memory fallback', () => {
  assert.throws(() => resolveIndexPath({}), /DSH home/u)
  assert.throws(() => resolvePluginDataDir({ dshHome: '' }), /DSH home/u)
})

test('an explicitly configured in-memory index is still allowed for debugging', () => {
  assert.equal(resolveIndexPath({ configured: ':memory:' }), ':memory:')
})
