/**
 * Pins the plugin's service dependencies.
 *
 * `connection` does not wait for `webServer`, and the core `webserver` row waits
 * for `webStartup` (the parsed command line). A plugin that injects only
 * `connection` therefore has `apply` run before `webServer` exists, which on
 * DSH 0.3 made `assertRequiredSeams` fail ("the `webServer` service ... is
 * unavailable") and froze that message in `seamError` for the whole session.
 *
 * The dependency is declared twice: `inject` in `index.js` (the plugin's own
 * contract) and `inject:` in `cordis.patch.yml` (the Loader row that mounts it).
 * Both must name `webServer`, so a regression in either place fails here
 * instead of at activation time on a user's machine.
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { register } from 'node:module'

// `index.js` imports `@deepseek-ai/schemastery`, which only the dsh host provides.
const STUB_URL = pathToFileURL(join(import.meta.dirname, 'stubs', 'schemastery.js')).href
register(`data:text/javascript,${encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === '@deepseek-ai/schemastery') {
    return { url: ${JSON.stringify(STUB_URL)}, shortCircuit: true }
  }
  return next(specifier, context)
}
`)}`)

const plugin = await import('../index.js')

/** The names listed under the first `inject:` key of the patch row. */
function patchInject() {
  const lines = readFileSync(join(import.meta.dirname, '..', 'cordis.patch.yml'), 'utf8').split(/\r?\n/u)
  const start = lines.findIndex((line) => /^\s+inject:\s*$/u.test(line))
  assert.notEqual(start, -1, 'cordis.patch.yml has no `inject:` list')
  const names = []
  for (const line of lines.slice(start + 1)) {
    const item = /^\s+-\s+(\S+)\s*$/u.exec(line)
    if (item === null) break
    names.push(item[1])
  }
  return names
}

describe('service dependencies', () => {
  it('index.js injects connection and webServer', () => {
    assert.deepEqual([...plugin.inject].sort(), ['connection', 'webServer'])
  })

  it('apply carries the same dependencies the module declares', () => {
    assert.deepEqual(plugin.apply.inject, plugin.inject)
  })

  it('the Loader row in cordis.patch.yml injects the same services', () => {
    assert.deepEqual(patchInject().sort(), [...plugin.inject].sort())
  })

  it('never depends on the removed settings service', () => {
    assert.ok(!plugin.inject.includes('settings'))
    assert.ok(!patchInject().includes('settings'))
  })
})
