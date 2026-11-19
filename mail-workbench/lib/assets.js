/**
 * The remote-image proxy.
 *
 * Mail image URLs cannot be enumerated in advance, so a hostname allow-list is
 * not the defence. The real hazard is SSRF: the Host sits inside a corporate
 * network and would happily fetch `http://10.x` or the Harness port on
 * localhost. Every request is therefore resolved first and classified by the
 * address it actually points at.
 */

import { AppError, ERROR_CODES } from './errors.js'

export const ASSET_PATH = '/api/mail-workbench.asset'

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:'])
const ALLOWED_IMAGE_TYPES = /^image\//iu

function denied(message) {
  return new AppError(ERROR_CODES.denied, message)
}

function parseIPv4(value) {
  const parts = value.split('.')
  if (parts.length !== 4) return null
  const octets = parts.map((part) => (/^\d{1,3}$/u.test(part) ? Number(part) : Number.NaN))
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return null
  return octets
}

/**
 * Classify an address literal.
 *
 * @returns {'loopback'|'private'|'link-local'|'public'}
 */
export function classifyAssetTarget(address) {
  if (typeof address !== 'string') return 'public'
  const value = address.trim().toLowerCase()

  if (value === '::1' || value === '0:0:0:0:0:0:0:1') return 'loopback'
  if (value.startsWith('fe80:')) return 'link-local'
  if (value.startsWith('fc') || value.startsWith('fd')) return 'private'
  if (value === '::' || value === '0.0.0.0') return 'loopback'

  // IPv4-mapped IPv6 (`::ffff:127.0.0.1`) resolves to the IPv4 address a socket
  // actually dials, so it must be judged as that address, not as opaque IPv6.
  const mapped = /^(?:0{0,4}:){0,5}:?ffff:(\d{1,3}(?:\.\d{1,3}){3})$/u.exec(value)
  const candidate = mapped === null ? value : mapped[1]

  const octets = parseIPv4(candidate)
  if (octets === null) return 'public'
  const [a, b] = octets

  if (a === 127) return 'loopback'
  if (a === 10) return 'private'
  if (a === 192 && b === 168) return 'private'
  if (a === 172 && b >= 16 && b <= 31) return 'private'
  if (a === 169 && b === 254) return 'link-local'
  if (a === 0) return 'loopback'
  return 'public'
}

export function isPrivateAddress(address) {
  return classifyAssetTarget(address) !== 'public'
}

function assertImageType(contentType) {
  const type = typeof contentType === 'string' ? contentType.split(';', 1)[0].trim() : ''
  if (!ALLOWED_IMAGE_TYPES.test(type)) {
    throw denied('the resource is not an image')
  }
  return type
}

/**
 * Answer a successful proxy result as the image itself.
 *
 * `<img src>` needs bytes with the right content type; a JSON envelope here
 * renders as a broken image. `no-store` because the point of the proxy is that
 * the reader asked once, for this moment.
 */
export function toAssetResponse({ contentType, content }) {
  return new Response(Buffer.from(content, 'base64'), {
    status: 200,
    headers: {
      'content-type': contentType,
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'",
    },
  })
}

/** An asset failure the panel can read: status + a coded error body. */
export function toAssetErrorResponse(error) {
  const code = typeof error?.code === 'string' ? error.code : 'internal'
  const status = code === 'denied' ? 403 : code === 'bad_request' ? 400 : 502
  return new Response(JSON.stringify({
    ok: false,
    error: { code, message: typeof error?.message === 'string' ? error.message : 'the resource could not be fetched' },
  }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

export function createAssetService({
  isAdmitted = () => true,
  resolveHost,
  fetchImpl,
  allowPrivate = false,
  maxBytes = 8 * 1024 * 1024,
  maxRedirects = 3,
} = {}) {
  if (typeof resolveHost !== 'function') throw new TypeError('resolveHost is required')
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl is required')

  async function assertAllowedTarget(url) {
    let parsed
    try {
      parsed = new URL(url)
    } catch {
      throw denied('the resource url is not a URL')
    }

    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
      throw denied('only http and https resources are proxied')
    }

    const addresses = await resolveHost(parsed.hostname)
    if (!Array.isArray(addresses) || addresses.length === 0) {
      throw denied('the resource host did not resolve')
    }

    for (const address of addresses) {
      const kind = classifyAssetTarget(address)
      if (kind === 'public') continue
      if (allowPrivate === true) continue
      throw denied(`refusing to proxy a ${kind} address`)
    }

    return parsed
  }

  async function fetchOnce(url) {
    try {
      // Many image hosts refuse a request with no browser-like identity, and
      // none of them should be allowed to hold the proxy open indefinitely.
      return await fetchImpl(url, {
        redirect: 'manual',
        headers: {
          accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,image/*;q=0.8',
          'user-agent': 'Mozilla/5.0 (compatible; MailWorkbench)',
        },
        signal: AbortSignal.timeout(15000),
      })
    } catch (cause) {
      // Without this the dispatcher reports only "the Host failed", which hides
      // whether it was DNS, a timeout, a proxy or a TLS problem.
      const detail = cause?.cause?.code ?? cause?.code ?? cause?.name ?? 'error'
      throw new AppError(ERROR_CODES.unavailable, `the resource could not be fetched (${detail})`)
    }
  }

  async function fetch(input = {}) {
    if (isAdmitted(input) !== true) throw denied('the caller is not admitted')

    const url = typeof input.url === 'string' ? input.url : ''
    if (url === '') throw new AppError(ERROR_CODES.badRequest, 'url is required')

    let current = url
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      await assertAllowedTarget(current)
      const response = await fetchOnce(current)

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location')
        if (typeof location !== 'string' || location === '') {
          throw denied('the resource redirected without a location')
        }
        current = new URL(location, current).toString()
        if (hop === maxRedirects) throw denied('too many redirects')
        continue
      }

      if (!response.ok) throw denied(`the resource answered ${response.status}`)

      const contentType = assertImageType(response.headers.get('content-type'))

      // Check the announced length before reading the body: reading first and
      // rejecting after would already have pulled an unbounded response into
      // memory.
      const announced = Number(response.headers.get('content-length'))
      if (Number.isFinite(announced) && announced > maxBytes) {
        throw denied(`the resource is too large (${announced} bytes)`)
      }

      const buffer = new Uint8Array(await response.arrayBuffer())
      if (buffer.byteLength > maxBytes) {
        throw denied(`the resource is too large (${buffer.byteLength} bytes)`)
      }

      return {
        url: current,
        contentType,
        bytes: buffer.byteLength,
        content: Buffer.from(buffer).toString('base64'),
      }
    }

    throw denied('too many redirects')
  }

  return {
    ops: { 'asset.fetch': fetch },
  }
}
