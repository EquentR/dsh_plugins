import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

/**
 * Seam C: the Client/Host contract, checked statically.
 *
 * The Client half cannot be rendered here, but the two things that actually
 * drift are checkable without a browser: the ops it calls must exist on the
 * Host, and the channel/path it addresses must be the one the Host registers.
 * This is the same intent as `auth-gateway`'s client contract test, done by
 * reading the shipped module rather than booting it.
 */

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')

async function clientSource() {
  return readFile(join(pluginRoot, 'client.js'), 'utf8')
}

async function hostSources() {
  const files = ['dispatch.js', 'accounts.js', 'privacy.js', 'diagnose.js', 'sync.js', 'mails.js', 'analyze.js', 'todos.js', 'assets.js', 'model.js']
  const parts = [await readFile(join(pluginRoot, 'index.js'), 'utf8')]
  for (const file of files) parts.push(await readFile(join(pluginRoot, 'lib', file), 'utf8'))
  return parts.join('\n')
}

function opsIn(source) {
  return [...new Set([...source.matchAll(/['"]([a-z]+\.[a-z]+)['"]\s*:/gu)].map((match) => match[1]))]
}

/** Only the ops the client actually addresses over the channel. */
function calledOps(source) {
  return [...new Set([...source.matchAll(/\bcall\(\s*['"]([a-z]+\.[a-z]+)['"]/gu)].map((match) => match[1]))]
}

test('every op the client calls exists on the host', async () => {
  const client = await clientSource()
  const host = await hostSources()
  const hostOps = new Set(opsIn(host))

  const called = calledOps(client)

  assert.ok(called.length >= 10, `expected the client to speak the op contract, found ${called.length}: ${called.join(', ')}`)
  for (const op of called) {
    assert.ok(hostOps.has(op), `the client calls ${op}, which the host does not implement`)
  }
})

test('the client addresses the channel the host registers', async () => {
  const client = await clientSource()
  const host = await readFile(join(pluginRoot, 'index.js'), 'utf8')

  // The Host must own an exact route the shared `/api` channel can reach, and
  // the endpoint name must be the same string on both sides. The carrier rejects
  // a route path without the `/api` mount.
  assert.match(host, /connection\.fetch\.register\(rpcRoute\)/u)
  assert.match(host, /RPC_PATH = '\/api\/mail-workbench'/u)
  assert.ok(!/RPC_PATH_BELOW_API/u.test(host), 'a bare path is rejected as an invalid exact route')
  assert.match(host, /RPC_CHANNEL = 'mail-workbench'/u)
  assert.match(client, /RPC_CHANNEL = 'mail-workbench'/u)
  assert.match(client, /connection\.rpc\.call\(\s*'\/api'/u)
})

test('the client sends the protocol version the host accepts', async () => {
  const client = await clientSource()
  const dispatch = await readFile(join(pluginRoot, 'lib', 'dispatch.js'), 'utf8')

  const hostVersion = /PROTOCOL_VERSION = (\d+)/u.exec(dispatch)[1]
  const clientVersion = /PROTOCOL_VERSION = (\d+)/u.exec(client)[1]

  assert.equal(clientVersion, hostVersion)
})

test('the client registers into both surfaces under one panel id', async () => {
  const client = await clientSource()

  assert.match(client, /name: 'main', key: PANEL_ID/u)
  assert.match(client, /name: 'sidebar\.panellist', id: PANEL_ID/u)
})

test('the client never imports a harness client package', async () => {
  const client = await clientSource()

  assert.ok(!/from\s+['"]@deepseek-ai\//u.test(client), 'a harness client import would break without notice')
  assert.ok(!/require\(\s*['"]@deepseek-ai\//u.test(client))
})

test('the client is a module-loader module with the package id', async () => {
  const client = await clientSource()

  assert.match(client, /__ModuleLoader__\.load\(/u)
  assert.match(client, /id:\s*["']@dsh-plugins\/mail-workbench["']/u)
})

test('the client does not reach the bare webserver routes', async () => {
  const client = await clientSource()

  assert.ok(!/\/_dsh\//u.test(client), 'business calls belong on the shared /api channel')
})

test('the client asks the host to sanitize; it never renders raw mail html into the page', async () => {
  const client = await clientSource()

  assert.match(client, /srcDoc/u, 'the body must be isolated in a frame')
  assert.match(client, /sandbox:/u)
  assert.ok(!/dangerouslySetInnerHTML/u.test(client), 'inserting mail html into the page would defeat the frame')
})

test('the client keeps the two privacy statements the product requires', async () => {
  const en = JSON.parse(await readFile(join(pluginRoot, 'locale', 'en.json'), 'utf8'))
  const zh = JSON.parse(await readFile(join(pluginRoot, 'locale', 'zh.json'), 'utf8'))

  for (const locale of [en, zh]) {
    assert.match(locale.gate.warning, /not complete|不是完整/u)
    assert.match(locale.gate.chainNote, /interceptor|拦截链/u)
  }
})

test('both locales carry the same key set', async () => {
  const en = JSON.parse(await readFile(join(pluginRoot, 'locale', 'en.json'), 'utf8'))
  const zh = JSON.parse(await readFile(join(pluginRoot, 'locale', 'zh.json'), 'utf8'))

  const flatten = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) => (
    value !== null && typeof value === 'object'
      ? flatten(value, `${prefix}${key}.`)
      : [`${prefix}${key}`]
  ))

  assert.deepEqual(flatten(zh).sort(), flatten(en).sort())
})
