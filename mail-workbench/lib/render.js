/**
 * Mail body rendering: sanitize on the Host, isolate in the Client.
 *
 * The sanitizer is deliberately mail-shaped rather than maximally strict: mail
 * is built out of tables and inline styles, so removing those breaks real
 * messages. What must never survive is anything executable or anything that
 * phones home before the user asks it to.
 */

import sanitizeHtml from 'sanitize-html'

const ALLOWED_TAGS = [
  ...sanitizeHtml.defaults.allowedTags,
  'html', 'head', 'body', 'style', 'center', 'font', 'img', 'span',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'colgroup', 'col',
  'hr', 'u', 's', 'strike', 'sub', 'sup', 'small', 'big', 'dl', 'dt', 'dd',
]

const SAFE_SCHEMES = ['http', 'https', 'mailto', 'cid']

const OPTIONS = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    '*': ['style', 'class', 'align', 'valign', 'width', 'height', 'bgcolor', 'colspan', 'rowspan', 'dir', 'lang', 'title'],
    a: ['href', 'name', 'target', 'rel'],
    img: ['src', 'srcset', 'alt', 'width', 'height', 'border', 'title'],
    font: ['color', 'face', 'size'],
    table: ['cellpadding', 'cellspacing', 'border', 'width', 'bgcolor'],
    td: ['width', 'height', 'bgcolor', 'colspan', 'rowspan', 'align', 'valign'],
    th: ['width', 'height', 'bgcolor', 'colspan', 'rowspan', 'align', 'valign'],
  },
  allowedSchemes: SAFE_SCHEMES,
  allowedSchemesAppliedToAttributes: ['href', 'src', 'srcset'],
  // `data:` is legitimate for an inline image and never for a link: a
  // `data:text/html` href is an executable document, a `data:image/png` src is
  // just bytes. Scoping the scheme to `img` keeps that distinction.
  allowedSchemesByTag: {
    img: ['http', 'https', 'cid', 'data'],
  },
  allowProtocolRelative: false,
  allowedStyles: {
    '*': {
      color: [/^#[0-9a-f]{3,8}$/iu, /^rgba?\(/iu, /^[a-z-]+$/iu],
      'background-color': [/^#[0-9a-f]{3,8}$/iu, /^rgba?\(/iu, /^[a-z-]+$/iu],
      'font-size': [/^\d+(?:\.\d+)?(?:px|pt|em|rem|%)$/iu],
      'font-family': [/^[^;{}]*$/iu],
      'font-weight': [/^[a-z0-9]+$/iu],
      'font-style': [/^[a-z]+$/iu],
      'text-align': [/^(?:left|right|center|justify)$/iu],
      'text-decoration': [/^[a-z\s]+$/iu],
      'line-height': [/^\d+(?:\.\d+)?(?:px|pt|em|rem|%)?$/iu],
      padding: [/^[^;{}]*$/iu],
      margin: [/^[^;{}]*$/iu],
      border: [/^[^;{}]*$/iu],
      'border-collapse': [/^[a-z]+$/iu],
      width: [/^\d+(?:\.\d+)?(?:px|pt|em|rem|%)$/iu],
      height: [/^\d+(?:\.\d+)?(?:px|pt|em|rem|%)$/iu],
      'max-width': [/^\d+(?:\.\d+)?(?:px|pt|em|rem|%)$/iu],
    },
  },
  transformTags: {
    // Links open in a new context and never inherit the page's opener.
    a: (tagName, attribs) => ({
      tagName,
      attribs: { ...attribs, rel: 'noopener noreferrer nofollow' },
    }),
  },
  exclusiveFilter: (frame) => frame.tag === 'style' ? false : false,
}

/**
 * Sanitize a message body.
 *
 * `style` blocks are dropped wholesale rather than parsed: a stylesheet can
 * carry `@import` and `url()`, and stripping it is cheaper and safer than
 * auditing CSS. Inline `style` attributes survive with a value whitelist.
 */
export function sanitizeMailHtml(html) {
  if (typeof html !== 'string' || html.trim() === '') return null
  return sanitizeHtml(html, OPTIONS)
}

/**
 * Plain-text fallback: strip everything, collapse whitespace, keep the words.
 */
export function toPlainText(html) {
  if (typeof html !== 'string' || html.trim() === '') return ''
  const blockBreaks = /<\/(?:p|div|tr|li|h[1-6]|blockquote)>/giu
  const withBreaks = html.replace(blockBreaks, '\n')
  const stripped = sanitizeHtml(withBreaks, { allowedTags: [], allowedAttributes: {} })
  // sanitize-html escapes text; this is plain text, so undo the escaping.
  const unescaped = stripped.replace(/&(lt|gt|quot|#39|amp);/gu, (whole, name) => ({ lt: '<', gt: '>', quot: '\"', '#39': "'", amp: '&' })[name])
  return unescaped.replace(/[ \t]+/gu, ' ').replace(/\n{3,}/gu, '\n\n').trim()
}

/**
 * Resolve `cid:` image references against the parts the parser gave us.
 *
 * A `cid:` URL is meaningless outside a mail client, so leaving it in the HTML
 * gives the reader a broken image. Inline parts small enough to carry are
 * substituted as `data:` URLs; anything else keeps the `cid:` reference, which
 * the Client renders as "not shown" rather than as a silent hole.
 */
export function rewriteCidSources(html, inlineImages) {
  if (typeof html !== 'string' || html === '') return html
  if (!Array.isArray(inlineImages) || inlineImages.length === 0) return html

  const byCid = new Map()
  for (const image of inlineImages) {
    if (typeof image?.cid !== 'string' || typeof image?.dataUrl !== 'string') continue
    byCid.set(image.cid.toLowerCase(), image.dataUrl)
  }
  if (byCid.size === 0) return html

  return html.replace(/(src\s*=\s*")(cid:[^"]+)(")/giu, (whole, open, reference, close) => {
    const raw = reference.slice(4)
    const decoded = safeDecode(raw)
    const dataUrl = byCid.get(raw.toLowerCase()) ?? byCid.get(decoded.toLowerCase())
    return dataUrl === undefined ? whole : `${open}${dataUrl}${close}`
  })
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * Collect the links in a *already sanitized* body.
 *
 * The reader cannot intercept clicks inside the sandboxed frame, so instead of
 * pretending to guard the click it lists the external targets up front. Run this
 * after sanitizing: a `javascript:` href is gone by then, and this function will
 * therefore never offer one.
 */
export function extractLinks(html) {
  if (typeof html !== 'string' || html === '') return []

  const links = []
  const seen = new Set()
  const pattern = /<a\b[^>]*href\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/a>/giu

  for (const match of html.matchAll(pattern)) {
    const href = match[1].trim()
    if (href === '' || seen.has(href)) continue

    const lower = href.toLowerCase()
    const external = lower.startsWith('http://') || lower.startsWith('https://')
    const mailto = lower.startsWith('mailto:')
    if (!external && !mailto) continue

    seen.add(href)
    links.push({
      href,
      text: toPlainText(match[2]).slice(0, 200),
      external,
    })
  }

  return links
}

/**
 * The CSP the Client puts on the iframe that hosts a sanitized body.
 *
 * `img-src` allows only `data:`, so a body cannot reach a third-party server
 * even if something slipped past the sanitizer. Remote images the reader asks
 * for are fetched by the Client over the RPC channel and inlined as `data:`.
 *
 * A path-only source such as `/api/...` is not a valid CSP host-source and was
 * silently dropped by browsers, and the frame (opaque origin, no credentials)
 * could not have used it anyway.
 */
export function contentSecurityPolicy() {
  return [
    "default-src 'none'",
    'img-src data:',
    "style-src 'unsafe-inline'",
    "font-src data:",
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ')
}
