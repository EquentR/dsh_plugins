import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

/**
 * Loads the Client module the way the browser's module loader would, with a
 * React stub, so the pure decisions inside it can be tested at all.
 *
 * This does not render anything: it exercises the arithmetic and the link
 * policy, which are the parts that can be wrong silently.
 */

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')

function reactStub() {
  const createElement = (type, props, ...children) => ({ type, props, children })
  return {
    createElement,
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
    useMemo: (factory) => factory(),
    useCallback: (fn) => fn,
    useRef: () => ({ current: null }),
  }
}

async function loadClient() {
  const source = await readFile(join(pluginRoot, 'client.js'), 'utf8')
  const registered = []

  const windowStub = {
    __ModuleLoader__: {
      load(descriptor) { registered.push(descriptor) },
    },
  }

  // The module is a script, not an ESM module: it registers itself and exports
  // through the factory's `module.exports`.
  // eslint-disable-next-line no-new-func
  new Function('window', source)(windowStub)

  assert.equal(registered.length, 1, 'the module must register exactly one factory')
  const exports = registered[0].factory(() => reactStub())
  return { descriptor: registered[0], exports }
}

test('the module registers under the package id', async () => {
  const { descriptor } = await loadClient()
  assert.equal(descriptor.id, '@dsh-plugins/mail-workbench')
})

test('the client declares the services it needs', async () => {
  const { exports } = await loadClient()
  assert.deepEqual(exports.inject, ['slots', 'locale', 'connection'])
  assert.equal(typeof exports.apply, 'function')
})

test('an empty list renders nothing and does not divide by zero', async () => {
  const { exports } = await loadClient()

  assert.deepEqual(exports.visibleRange({ scrollTop: 0, viewportHeight: 400, rowHeight: 64, total: 0 }), {
    start: 0, end: 0, padTop: 0, padBottom: 0,
  })
})

test('the window covers the viewport plus the overscan on each side', async () => {
  const { exports } = await loadClient()

  // 640px / 64px rows puts the first visible row at 10. A 400px viewport shows
  // ceil(400/64)+1 = 8 rows (the +1 covers a partially visible last row), so the
  // window is [10-4, 10+8+4).
  const range = exports.visibleRange({ scrollTop: 640, viewportHeight: 400, rowHeight: 64, total: 1000, overscan: 4 })

  assert.equal(range.start, 6)
  assert.equal(range.end, 22)
  assert.equal(range.padTop, 6 * 64)
  assert.equal(range.padBottom, (1000 - 22) * 64)
})

test('the window never runs past either end of the list', async () => {
  const { exports } = await loadClient()

  const atTop = exports.visibleRange({ scrollTop: 0, viewportHeight: 400, rowHeight: 64, total: 8 })
  assert.equal(atTop.start, 0)
  assert.equal(atTop.end, 8, 'a short list is fully rendered')
  assert.equal(atTop.padBottom, 0)

  const atEnd = exports.visibleRange({ scrollTop: 100000, viewportHeight: 400, rowHeight: 64, total: 100 })
  assert.equal(atEnd.end, 100)
  assert.equal(atEnd.padBottom, 0)
})

test('a negative scroll offset does not produce negative padding', async () => {
  const { exports } = await loadClient()

  const range = exports.visibleRange({ scrollTop: -50, viewportHeight: 400, rowHeight: 64, total: 100 })

  assert.equal(range.start, 0)
  assert.ok(range.padTop >= 0)
})

test('the window keeps a bounded number of rows even for a huge list', async () => {
  const { exports } = await loadClient()

  const range = exports.visibleRange({ scrollTop: 64000, viewportHeight: 400, rowHeight: 64, total: 1000000, overscan: 4 })

  assert.ok(range.end - range.start < 30, `rendered ${range.end - range.start} rows`)
})

test('only http and https links count as external', async () => {
  const { exports } = await loadClient()

  assert.equal(exports.isExternalHref('https://evil.example.com/a'), true)
  assert.equal(exports.isExternalHref('HTTP://EVIL.EXAMPLE.COM'), true)
  assert.equal(exports.isExternalHref('mailto:someone@corp.example'), false)
  assert.equal(exports.isExternalHref('#anchor'), false)
  assert.equal(exports.isExternalHref(''), false)
  assert.equal(exports.isExternalHref(undefined), false)
})

test('remote images stay blocked until allowed, and are inlined as data urls when resolved', async () => {
  const { exports } = await loadClient()
  const html = '<p><img src="https://tracker.example/pixel.gif?a=1&amp;b=2" srcset="https://x.example/2x.png 2x"><img src="data:image/png;base64,AAA"></p>'
  const url = 'https://tracker.example/pixel.gif?a=1&b=2'

  assert.deepEqual(exports.collectRemoteImages(html), [url], 'the url to fetch is the unescaped one')

  const blocked = exports.rewriteRemoteImages(html, { allow: false, resolved: { [url]: 'data:image/png;base64,AAAA' } })
  assert.ok(!/tracker\.example/u.test(blocked), 'a remote image must not be requested by default')
  assert.ok(!/srcset/u.test(blocked), 'srcset could name a second url')

  const allowed = exports.rewriteRemoteImages(html, { allow: true, resolved: { [url]: 'data:image/png;base64,AAAA' } })
  assert.match(allowed, /src="data:image\/png;base64,AAAA"/u)
  assert.match(allowed, /src="data:image\/png;base64,AAA"/u, 'an inline image is left alone')

  const unresolved = exports.rewriteRemoteImages(html, { allow: true, resolved: { [url]: null } })
  assert.ok(!/tracker\.example/u.test(unresolved), 'a failed image leaves an empty source, not the remote url')
})

test('only plain base64 images become data urls', async () => {
  const { exports } = await loadClient()

  assert.equal(exports.toDataUrl({ contentType: 'image/png', content: 'AAAA' }), 'data:image/png;base64,AAAA')
  assert.equal(exports.toDataUrl({ contentType: 'text/html', content: 'AAAA' }), null)
  assert.equal(exports.toDataUrl({ contentType: 'image/png', content: 'AA"><script>' }), null, 'it cannot break out of the attribute')
  assert.equal(exports.toDataUrl({ contentType: 'image/png"x', content: 'AAAA' }), null)
  assert.equal(exports.toDataUrl(undefined), null)
})
test('every key the client asks for exists in both dictionaries', async () => {
  const { exports } = await loadClient()
  const source = await readFile(join(pluginRoot, 'client.js'), 'utf8')

  // The bug this pins down: `ctx.locale.t` does not exist, so every label
  // rendered as its raw key. The client must carry its own dictionaries.
  assert.equal(typeof exports.dictionaries, 'object')
  const zh = exports.dictionaries.zh
  const en = exports.dictionaries.en

  const asked = new Set([...source.matchAll(/\bt\(\s*'([a-zA-Z]+\.[a-zA-Z]+)'/gu)].map((match) => match[1]))
  // `field(t, 'account.x', ...)` is a label lookup too. The old version of this
  // test missed it, which is how `account.usernameFormat` and `account.scope`
  // shipped as raw keys.
  for (const match of source.matchAll(/\bfield\(\s*t\s*,\s*'([a-zA-Z]+\.[a-zA-Z]+)'/gu)) asked.add(match[1])
  // Dynamically composed keys cannot be found by a regex over literals, so they
  // are enumerated. If a new dynamic prefix appears, this list is where it goes.
  for (const step of ['dns', 'tcp', 'tls', 'auth', 'fetch']) asked.add(`diagnose.${step}`)
  for (const reason of ['BodyUnavailable', 'RulesDisabled', 'NoKeywords', 'NoScope', 'CheckFailed']) {
    asked.add(`gate.reason${reason}`)
  }
  for (const key of ['title', 'emptyTitle', 'emptyBody', 'emptyAccountAction', 'loading', 'panel']) asked.add(key)

  assert.ok(asked.size > 60, `expected the client to ask for many keys, found ${asked.size}`)
  for (const key of asked) {
    assert.ok(typeof zh[key] === 'string' && zh[key] !== '', `zh dictionary is missing "${key}"`)
    assert.ok(typeof en[key] === 'string' && en[key] !== '', `en dictionary is missing "${key}"`)
  }
})

test('the client registers its dictionaries with the locale service', async () => {
  const source = await readFile(join(pluginRoot, 'client.js'), 'utf8')

  assert.match(source, /locale\.register\(LOCALE_NS, \{ zh: ZH_DICT, en: EN_DICT \}\)/u)
  assert.match(source, /locale\.bind\(LOCALE_NS\)/u)
  assert.ok(!/ctx\.locale\?\.t/u.test(source), 'ctx.locale.t does not exist')
})

/**
 * The theme tokens the client is actually allowed to reference.
 *
 * Taken from `cordis_inspect_query` (platform client, provider Theme,
 * method listTokens). Referencing anything else is not a style choice — an
 * undefined custom property makes the declaration silently fall back, which is
 * how a white button ended up with white text in dark mode.
 */
const THEME_TOKENS = new Set([
  '--dsw-alias-bg-base',
  '--dsw-alias-bg-layer-1',
  '--dsw-alias-bg-layer-2',
  '--dsw-alias-bg-overlay',
  '--dsw-alias-border-l1',
  '--dsw-alias-border-l2',
  '--dsw-alias-brand-primary',
  '--dsw-alias-label-primary',
  '--dsw-alias-label-secondary',
  '--dsw-alias-state-error-primary',
  '--dsw-alias-state-idle-primary',
  '--dsw-alias-state-success-primary',
  '--dsw-alias-state-warn-primary',
  '--dsw-specific-sidebar-fill',
])

test('the client references only theme tokens that exist', async () => {
  const source = await readFile(join(pluginRoot, 'client.js'), 'utf8')

  const used = [...new Set([...source.matchAll(/var\((--dsw-[a-z0-9-]+)/gu)].map((match) => match[1]))]

  assert.ok(used.length > 5, `expected the client to use theme tokens, found ${used.length}`)
  for (const token of used) {
    assert.ok(THEME_TOKENS.has(token), `${token} is not a real theme token; an undefined token silently falls back`)
  }
})

test('the primary button does not assume a foreground-on-brand token', async () => {
  const source = await readFile(join(pluginRoot, 'client.js'), 'utf8')

  // There is no on-brand label token in this theme. The filled brand button of the
  // prototype uses the inverse surface colour as its foreground, which flips with
  // the theme instead of assuming white.
  const rule = /\.mw-btn-primary\{([^}]*)\}/u.exec(source)
  assert.ok(rule !== null, '.mw-btn-primary rule is missing')
  assert.ok(!/label-on-brand/u.test(rule[1]), 'label-on-brand does not exist in this theme')
  assert.match(rule[1], /color:\s*var\(--dsw-alias-bg-layer-1\)/u)
})

test('the carrier result is read as the plugin envelope, not unwrapped again', async () => {
  const { exports } = await loadClient()
  const { readEnvelope } = exports

  // What `rpc.call` actually resolves to for this plugin: the route's result,
  // which is already `{ ok, value }`. The earlier bug read `.value` of this and
  // reported every successful call as a transport failure.
  assert.deepEqual(readEnvelope({ ok: true, value: { accounts: [] } }), { ok: true, value: { accounts: [] } })
  assert.deepEqual(readEnvelope({ ok: false, error: { code: 'gated', message: 'no' } }), { ok: false, error: { code: 'gated', message: 'no' } })

  // A carrier that does not itself carry a boolean `ok` (an adapter that wraps
  // the result once more) is still understood.
  assert.deepEqual(readEnvelope({ value: { ok: true, value: 7 } }), { ok: true, value: 7 })

  // Nothing usable.
  assert.equal(readEnvelope(undefined), undefined)
  assert.equal(readEnvelope(null), undefined)
  assert.equal(readEnvelope('nope'), undefined)
  assert.equal(readEnvelope({ value: { accounts: [] } }), undefined)
})

test('a rejected carrier call is turned into an error, never an unhandled rejection', async () => {
  const source = await readFile(join(pluginRoot, 'client.js'), 'utf8')

  // `rpc.call` rejects on 401/404/dropped socket. If that rejection escapes the
  // click handler, `setSaving(false)` never runs: the button stays disabled and
  // nothing is said. Both protections are asserted here.
  const callBlock = /async function call\(op[\s\S]*?\n  \}/u.exec(source)
  assert.ok(callBlock !== null, 'call() is missing')
  assert.match(callBlock[0], /try \{[\s\S]*await connection\.rpc\.call/u)
  assert.match(callBlock[0], /catch/u)
  assert.match(callBlock[0], /readEnvelope\(carrier\)/u)

  const saveBlock = /const save = async[\s\S]*?\n  \}/u.exec(source)
  assert.ok(saveBlock !== null, 'save() is missing')
  assert.match(saveBlock[0], /setSaving\(true\)/u)
  assert.match(saveBlock[0], /finally \{[\s\S]{0,120}?setSaving\(false\)/u)
})

test('moving the list cursor stays inside the list', async () => {
  const { exports } = await loadClient()

  assert.equal(exports.nextIndex({ current: null, delta: 1, total: 5 }), 0, 'first press selects the first row')
  assert.equal(exports.nextIndex({ current: 2, delta: 1, total: 5 }), 3)
  assert.equal(exports.nextIndex({ current: 2, delta: -1, total: 5 }), 1)
  assert.equal(exports.nextIndex({ current: 4, delta: 1, total: 5 }), 4, 'it does not run past the end')
  assert.equal(exports.nextIndex({ current: 0, delta: -1, total: 5 }), 0, 'or before the start')
  assert.equal(exports.nextIndex({ current: 0, delta: 1, total: 0 }), null, 'an empty list has no cursor')
})
