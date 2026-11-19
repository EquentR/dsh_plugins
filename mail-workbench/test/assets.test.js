import test from 'node:test'
import assert from 'node:assert/strict'

import { createAssetService, isPrivateAddress, classifyAssetTarget } from '../lib/assets.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'

const publicResolver = async () => ['93.184.216.34']
const privateResolver = async () => ['10.0.0.7']

function harness({ resolver = publicResolver, fetchImpl, allowPrivate = false, maxBytes = 1024, maxRedirects = 3 } = {}) {
  const service = createAssetService({
    isAdmitted: () => true,
    resolveHost: resolver,
    fetchImpl: fetchImpl ?? (async () => new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: { 'content-type': 'image/png' },
    })),
    allowPrivate,
    maxBytes,
    maxRedirects,
  })
  return { service, dispatch: createDispatcher({ ops: service.ops }) }
}

function request(dispatch, url) {
  return dispatch({ v: PROTOCOL_VERSION, op: 'asset.fetch', url })
}

test('a public image is proxied back with its content type', async () => {
  const { dispatch } = harness()

  const response = await request(dispatch, 'https://images.example.com/a.png')

  assert.equal(response.ok, true)
  assert.equal(response.value.contentType, 'image/png')
  assert.equal(response.value.bytes, 3)
})

test('a non-http scheme is refused', async () => {
  const { dispatch } = harness()

  for (const url of ['file:///C:/secret.txt', 'ftp://example.com/a.png']) {
    const response = await request(dispatch, url)
    assert.equal(response.ok, false, url)
    assert.equal(response.error.code, 'denied', url)
  }
})

test('loopback and private addresses are refused', async () => {
  const { dispatch } = harness({ resolver: privateResolver })

  const response = await request(dispatch, 'http://intranet.example.com/a.png')

  assert.equal(response.ok, false)
  assert.match(response.error.message, /private|loopback|内网/iu)
})

test('a hostname that resolves to a private address is refused even though the name looks public', async () => {
  const { dispatch } = harness({ resolver: async () => ['127.0.0.1'] })

  const response = await request(dispatch, 'http://totally-public.example.com/a.png')

  assert.equal(response.ok, false)
})

test('the private-address block can be lifted by an explicit opt-in', async () => {
  const { dispatch } = harness({ resolver: privateResolver, allowPrivate: true })

  const response = await request(dispatch, 'http://intranet.example.com/a.png')

  assert.equal(response.ok, true)
})

test('a body larger than the cap is refused', async () => {
  const { dispatch } = harness({ maxBytes: 2 })

  const response = await request(dispatch, 'https://images.example.com/a.png')

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'denied')
  assert.match(response.error.message, /large|大/iu)
})

test('a non-image content type is refused', async () => {
  const { dispatch } = harness({
    fetchImpl: async () => new Response('hello', { status: 200, headers: { 'content-type': 'text/html' } }),
  })

  const response = await request(dispatch, 'https://images.example.com/a.html')

  assert.equal(response.ok, false)
  assert.match(response.error.message, /image/iu)
})

test('too many redirects are refused', async () => {
  const { dispatch } = harness({
    maxRedirects: 1,
    fetchImpl: async () => new Response(null, { status: 302, headers: { location: 'https://images.example.com/next.png' } }),
  })

  const response = await request(dispatch, 'https://images.example.com/a.png')

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'denied')
})

test('a caller that is not admitted never reaches the network', async () => {
  let touched = false
  const service = createAssetService({
    isAdmitted: () => false,
    resolveHost: publicResolver,
    fetchImpl: async () => {
      touched = true
      return new Response(new Uint8Array([1]), { status: 200, headers: { 'content-type': 'image/png' } })
    },
  })
  const dispatch = createDispatcher({ ops: service.ops })

  const response = await request(dispatch, 'https://images.example.com/a.png')

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'denied')
  assert.equal(touched, false)
})

test('a fetched image is answered as bytes with its own content type', async () => {
  const { toAssetResponse } = await import('../lib/assets.js')

  const response = toAssetResponse({ contentType: 'image/png', content: Buffer.from([1, 2, 3]).toString('base64') })

  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'image/png')
  assert.match(response.headers.get('cache-control'), /no-store/u)
  const bytes = new Uint8Array(await response.arrayBuffer())
  assert.deepEqual([...bytes], [1, 2, 3])
})

test('an asset failure is answered as json so the panel can explain it', async () => {
  const { toAssetErrorResponse } = await import('../lib/assets.js')

  const response = toAssetErrorResponse({ code: 'denied', message: 'refusing to proxy a private address' })

  assert.equal(response.status, 403)
  assert.equal(response.headers.get('content-type')?.split(';')[0], 'application/json')
  const body = await response.json()
  assert.equal(body.error.code, 'denied')
})

test('the addressee classifier names the reason', () => {
  assert.equal(classifyAssetTarget('127.0.0.1'), 'loopback')
  assert.equal(classifyAssetTarget('::1'), 'loopback')
  assert.equal(classifyAssetTarget('10.1.2.3'), 'private')
  assert.equal(classifyAssetTarget('192.168.1.1'), 'private')
  assert.equal(classifyAssetTarget('172.16.0.1'), 'private')
  assert.equal(classifyAssetTarget('169.254.1.1'), 'link-local')
  assert.equal(classifyAssetTarget('93.184.216.34'), 'public')
})

test('an IPv4-mapped IPv6 loopback is judged by the address a socket would dial', () => {
  assert.equal(classifyAssetTarget('::ffff:127.0.0.1'), 'loopback')
  assert.equal(classifyAssetTarget('::ffff:10.0.0.7'), 'private')
  assert.equal(classifyAssetTarget('::ffff:169.254.1.1'), 'link-local')
  assert.equal(classifyAssetTarget('::ffff:93.184.216.34'), 'public')
})

test('a response whose announced length exceeds the cap is refused before it is read', async () => {
  let bodyRead = false
  const { dispatch } = harness({
    maxBytes: 4,
    fetchImpl: async () => ({
      status: 200,
      ok: true,
      headers: new Headers({ 'content-type': 'image/png', 'content-length': '999999' }),
      arrayBuffer: async () => {
        bodyRead = true
        return new ArrayBuffer(999999)
      },
    }),
  })

  const response = await request(dispatch, 'https://images.example.com/big.png')

  assert.equal(response.ok, false)
  assert.match(response.error.message, /large|大/iu)
  assert.equal(bodyRead, false, 'the body must not be pulled in before the size check')
})

test('the private address detector agrees with the classifier', () => {
  assert.equal(isPrivateAddress('127.0.0.1'), true)
  assert.equal(isPrivateAddress('10.0.0.1'), true)
  assert.equal(isPrivateAddress('8.8.8.8'), false)
})
