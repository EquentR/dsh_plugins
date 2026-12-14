/**
 * Tests for Loader-entry-id discovery.
 *
 * The runtime id is NOT the id written in cordis.patch.yml: a row inserted
 * through an `include:` layer surfaces as `include:<patchId>` (verified against
 * the live desktop profile, where the patch says `dsh-auth-gateway` but
 * Config.listConfigs reports `include:dsh-auth-gateway`). `settings.update()`
 * keys on the runtime id, so guessing the patch id makes every save fail.
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

const { discoverNamespace, isOwnFiber, settingsNamespace } = await import('../lib/settings-rpc.js')

/**
 * What the Loader really stores in `Entry.fiber`.
 *
 * `registry.plugin()` returns `Object.create(fiber)` (a thenable wrapper whose
 * prototype is the real Fiber), while `ctx.fiber` inside `apply` is the real
 * Fiber. The two are never `===`. Verified against the DSH 0.3.0-rc.1 runtime.
 */
function wrapLikeRegistry(fiber) {
  const wrapped = Object.create(fiber)
  wrapped.then = () => {}
  return wrapped
}

function ctxWith(configEditor, fiber = {}) {
  return {
    fiber,
    get(name) {
      if (name === 'configEditor') return configEditor
      return undefined
    },
  }
}

describe('discoverNamespace', () => {
  it('prefers the live entry id over the patch id', () => {
    const fiber = {}
    const ctx = ctxWith({
      entries: () => [
        { fiber: { other: true }, options: { id: 'some-other-row' } },
        { fiber, options: { id: 'include:dsh-auth-gateway' } },
      ],
    }, fiber)
    assert.equal(discoverNamespace(ctx), 'include:dsh-auth-gateway')
  })

  it('falls back to the composed configuration view', () => {
    const fiber = {}
    const ctx = ctxWith({
      configuration: () => [
        { entry: { id: 'include:dsh-auth-gateway', fiber }, inherited: {}, override: {} },
      ],
    }, fiber)
    assert.equal(discoverNamespace(ctx), 'include:dsh-auth-gateway')
  })

  it('accepts a bare `id` as well as `options.id`', () => {
    const fiber = {}
    const ctx = ctxWith({ entries: () => [{ id: 'include:dsh-auth-gateway', fiber }] }, fiber)
    assert.equal(discoverNamespace(ctx), 'include:dsh-auth-gateway')
  })

  it('returns undefined when the configEditor is missing', () => {
    assert.equal(discoverNamespace(ctxWith(undefined)), undefined)
  })

  it('returns undefined when no entry belongs to this fiber', () => {
    const ctx = ctxWith({ entries: () => [{ fiber: { other: true }, options: { id: 'x' } }] })
    assert.equal(discoverNamespace(ctx), undefined)
  })

  it('survives a throwing configEditor', () => {
    const ctx = ctxWith({
      entries() { throw new Error('boom') },
      configuration() { throw new Error('boom') },
    })
    assert.equal(discoverNamespace(ctx), undefined)
  })
})

describe('discoverNamespace against the real Loader entry shape', () => {
  it('finds the own entry when Entry.fiber is the registry wrapper, not ctx.fiber', () => {
    const fiber = { ctx: undefined }
    const wrapped = wrapLikeRegistry(fiber)
    // Precondition that made every save fail: the two are not strictly equal.
    assert.notEqual(wrapped, fiber)
    const ctx = ctxWith({
      entries: () => [
        { fiber: wrapLikeRegistry({}), options: { id: 'some-other-row' } },
        { fiber: wrapped, options: { id: 'include:dsh-auth-gateway' } },
      ],
    }, fiber)
    assert.equal(discoverNamespace(ctx), 'include:dsh-auth-gateway')
  })

  it('finds the own entry through entry.fiber.ctx.fiber, the way the Loader reaches it', () => {
    const fiber = {}
    // An unrelated object that only exposes the real fiber through `.ctx.fiber`.
    const entryFiber = { ctx: { fiber } }
    const ctx = ctxWith({ entries: () => [{ fiber: entryFiber, options: { id: 'include:dsh-auth-gateway' } }] }, fiber)
    assert.equal(discoverNamespace(ctx), 'include:dsh-auth-gateway')
  })

  it('does not claim another plugin\'s wrapped entry', () => {
    const ctx = ctxWith({
      entries: () => [{ fiber: wrapLikeRegistry({ other: true }), options: { id: 'some-other-row' } }],
    }, {})
    assert.equal(discoverNamespace(ctx), undefined)
  })
})

describe('isOwnFiber', () => {
  it('accepts strict equality', () => {
    const fiber = {}
    assert.equal(isOwnFiber(fiber, fiber), true)
  })

  it('accepts the registry wrapper of the same fiber', () => {
    const fiber = {}
    assert.equal(isOwnFiber(wrapLikeRegistry(fiber), fiber), true)
  })

  it('accepts a fiber reached through ctx.fiber', () => {
    const fiber = {}
    assert.equal(isOwnFiber({ ctx: { fiber } }, fiber), true)
  })

  it('rejects a different fiber and its wrapper', () => {
    const own = {}
    const other = {}
    assert.equal(isOwnFiber(other, own), false)
    assert.equal(isOwnFiber(wrapLikeRegistry(other), own), false)
  })

  it('rejects missing values instead of matching undefined to undefined', () => {
    assert.equal(isOwnFiber(undefined, undefined), false)
    assert.equal(isOwnFiber({}, undefined), false)
    assert.equal(isOwnFiber(undefined, {}), false)
    assert.equal(isOwnFiber(null, null), false)
  })

  it('survives an entry whose ctx throws on access', () => {
    const entryFiber = { get ctx() { throw new Error('disposed') } }
    assert.equal(isOwnFiber(entryFiber, {}), false)
  })
})

describe('settingsNamespace', () => {
  it('returns the id with no reason when discovery succeeds', () => {
    const fiber = {}
    const ctx = ctxWith({ entries: () => [{ fiber, options: { id: 'include:dsh-auth-gateway' } }] }, fiber)
    const resolved = settingsNamespace(ctx)
    assert.equal(resolved.namespace, 'include:dsh-auth-gateway')
    assert.equal(resolved.reason, undefined)
  })

  it('returns a readable reason instead of silently guessing', () => {
    const resolved = settingsNamespace(ctxWith(undefined))
    assert.equal(resolved.namespace, undefined)
    assert.match(String(resolved.reason), /Loader entry id/)
  })
})
