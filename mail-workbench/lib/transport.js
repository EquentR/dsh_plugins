/**
 * The one place IMAP/SMTP is constructed.
 *
 * Every network object the plugin can create comes from here, which is what lets
 * the sync engine and the diagnosis be tested against a scripted server (seam B)
 * and keeps the credential out of any other module.
 */

import { lookup } from 'node:dns/promises'
import tls from 'node:tls'

import { SECURITY_MODES } from './accounts.js'
import { AppError, ERROR_CODES } from './errors.js'
import { toPlainText } from './render.js'

/** Inline parts above this are left as `cid:` references rather than inflated into the HTML. */
const MAX_INLINE_BYTES = 64 * 1024

/**
 * The IMAP and MIME libraries are imported lazily.
 *
 * They are real runtime dependencies, but loading them at module scope would
 * make the whole plugin fail to activate on a profile where they are missing —
 * and would make every unit test pay for them. Loading them at the point of use
 * turns a missing dependency into one clear, actionable error on `diagnose`.
 */
async function loadImap() {
  try {
    const { ImapFlow } = await import('imapflow')
    return ImapFlow
  } catch {
    throw new AppError(
      ERROR_CODES.unavailable,
      'the imapflow package is not installed in this plugin directory; run pnpm install there',
    )
  }
}

async function loadMailParser() {
  try {
    const { simpleParser } = await import('mailparser')
    return simpleParser
  } catch {
    throw new AppError(
      ERROR_CODES.unavailable,
      'the mailparser package is not installed in this plugin directory; run pnpm install there',
    )
  }
}

/** System roots plus Node's bundled roots: enterprise CAs are in the former. */
function systemCa() {
  try {
    const defaultRoots = tls.getCACertificates('default')
    const systemRoots = tls.getCACertificates('system')
    return [...new Set([...defaultRoots, ...systemRoots])]
  } catch {
    return undefined
  }
}



export function tlsOptionsFor(account) {
  const base = { servername: account.imapHost }
  if (account.security === SECURITY_MODES.insecure) {
    return { ...base, rejectUnauthorized: false }
  }
  if (account.security === SECURITY_MODES.pinned && typeof account.pinnedCertificate === 'string') {
    return { ...base, ca: [account.pinnedCertificate] }
  }
  const ca = systemCa()
  return ca === undefined ? base : { ...base, ca }
}

/**
 * Map one ImapFlow message into the record the index stores.
 *
 * With `envelope: true` every header lives under `message.envelope` — reading
 * `message.subject` / `message.from` at the top level yields undefined and
 * stores empty rows. Both shapes are accepted so this survives either fetch
 * query.
 */
export function normalizeMailbox(message, folder) {
  if (message === null || message === undefined) return null
  if (typeof message !== 'object') return null

  const flags = Array.isArray(message.flags) ? [...message.flags] : []
  if (message.flags instanceof Set) flags.push(...message.flags)

  const envelope = message.envelope !== null && typeof message.envelope === 'object' ? message.envelope : undefined
  const firstAddress = (list) => {
    if (!Array.isArray(list) || list.length === 0) return undefined
    const entry = list[0]
    return entry !== null && typeof entry === 'object' ? entry : undefined
  }

  const fromEntry = firstAddress(envelope?.from) ?? firstAddress(message.from) ?? firstAddress(message.from?.value)
  const toList = Array.isArray(envelope?.to) ? envelope.to : (Array.isArray(message.to) ? message.to : (message.to?.value ?? []))
  const ccList = Array.isArray(envelope?.cc) ? envelope.cc : (Array.isArray(message.cc) ? message.cc : (message.cc?.value ?? []))

  const rawDate = envelope?.date ?? message.date ?? message.internalDate
  const date = rawDate instanceof Date && !Number.isNaN(rawDate.getTime())
    ? rawDate.toISOString()
    : (typeof rawDate === 'string' && rawDate !== '' ? rawDate : new Date(0).toISOString())

  const uid = Number(message.uid)

  return {
    uid: Number.isFinite(uid) ? uid : undefined,
    messageId: envelope?.messageId ?? message.messageId ?? undefined,
    inReplyTo: envelope?.inReplyTo ?? message.inReplyTo ?? undefined,
    references: envelope?.references ?? message.references ?? undefined,
    subject: typeof envelope?.subject === 'string'
      ? envelope.subject
      : (typeof message.subject === 'string' ? message.subject : ''),
    from: {
      name: typeof fromEntry?.name === 'string' ? fromEntry.name : undefined,
      address: typeof fromEntry?.address === 'string' ? fromEntry.address : '',
    },
    to: toList.filter((entry) => entry !== null && typeof entry === 'object'),
    cc: ccList.filter((entry) => entry !== null && typeof entry === 'object'),
    date,
    flags,
    hasAttachments: (message.attachments?.length ?? 0) > 0,
    hasHtml: typeof message.html === 'string' && message.html !== '',
    folder,
  }
}

export function createTransport({ config = {}, readPassword } = {}) {
  if (typeof readPassword !== 'function') throw new TypeError('readPassword is required')

  async function imapFactory({ account, password }) {
    const ImapFlow = await loadImap()
    const client = new ImapFlow({
      host: account.imapHost,
      port: account.imapPort,
      secure: account.imapPort === 993,
      auth: { user: account.username, pass: password },
      tls: tlsOptionsFor(account),
      logger: false,
      disableAutoIdle: true,
    })

    return {
      capabilities: client.capabilities ?? new Set(),
      async connect() {
        await client.connect()
      },
      async login() {
        // ImapFlow authenticates during connect(); reaching here means it worked.
        return true
      },
      async list() {
        const list = []
        for await (const mailbox of client.list()) {
          list.push({ path: mailbox.path, name: mailbox.name, specialUse: mailbox.specialUse ?? null })
        }
        return list
      },
      async status(path) {
        const status = await client.status(path, { uidNext: true, uidValidity: true, messages: true, highestModseq: true })
        return {
          path,
          uidValidity: status.uidValidity,
          uidNext: status.uidNext,
          highestModseq: status.highestModseq ?? null,
          exists: status.messages,
        }
      },
      async select(path) {
        const mailbox = await client.mailboxOpen(path)
        return { path, exists: mailbox.exists, uidValidity: mailbox.uidValidity }
      },
      async fetchRange(startUid, endUid) {
        const mails = []
        for await (const message of client.fetch(`${startUid}:${endUid}`, {
          uid: true,
          envelope: true,
          flags: true,
          bodyStructure: true,
          headers: ['message-id', 'in-reply-to', 'references'],
        }, { uid: true })) {
          const normalized = normalizeMailbox(message, 'INBOX')
          if (normalized !== null && Number.isFinite(normalized.uid)) mails.push(normalized)
        }
        return mails
      },
      async fetchFlags() {
        const flags = []
        for await (const message of client.fetch('1:*', { uid: true, flags: true }, { uid: true })) {
          flags.push({ uid: Number(message.uid), flags: [...(message.flags ?? [])] })
        }
        return flags
      },
      async listUids() {
        const uids = []
        for await (const message of client.fetch('1:*', { uid: true }, { uid: true })) uids.push(Number(message.uid))
        return uids
      },
      // `fetchFlagsChangedSince` is deliberately NOT implemented here yet.
      // CONDSTORE's `CHANGEDSINCE` takes a modseq, and expressing it correctly
      // needs ImapFlow's modseq-aware fetch rather than a UID range; a wrong
      // implementation would silently sync the wrong mails. The sync engine
      // treats its absence as "no CONDSTORE" and uses the reconciliation
      // branch, which is correct for both server kinds.
      async logout() {
        await client.logout()
      },
      close() {
        try {
          client.close()
        } catch {
          // already closed
        }
      },
    }
  }

  /**
   * Fetch one body on demand. Read-only: `BODY.PEEK[]` never sets \Seen.
   */
  async function readBody({ account, folder, uid }) {
    const password = await readPassword(account.id)
    if (typeof password !== 'string' || password === '') return undefined

    const ImapFlow = await loadImap()
    const simpleParser = await loadMailParser()

    const client = new ImapFlow({
      host: account.imapHost,
      port: account.imapPort,
      secure: account.imapPort === 993,
      auth: { user: account.username, pass: password },
      tls: tlsOptionsFor(account),
      logger: false,
      disableAutoIdle: true,
    })

    try {
      await client.connect()
      await client.mailboxOpen(folder ?? 'INBOX')
      const message = await client.fetchOne(String(uid), { source: true }, { uid: true })
      if (message === false || message?.source === undefined) return undefined
      const parsed = await simpleParser(message.source)

      // Inline parts small enough to carry are handed over as data URLs so the
      // reader can actually show them; the rest keep their `cid:` reference and
      // the Client renders a placeholder instead of a hole.
      const inlineImages = []
      for (const attachment of parsed.attachments ?? []) {
        const cid = typeof attachment.cid === 'string' ? attachment.cid.replace(/^<|>$/gu, '') : undefined
        const isImage = typeof attachment.contentType === 'string' && attachment.contentType.startsWith('image/')
        if (cid === undefined || !isImage) continue
        if (typeof attachment.size === 'number' && attachment.size > MAX_INLINE_BYTES) continue
        const content = attachment.content
        if (!(content instanceof Uint8Array) && !Buffer.isBuffer(content)) continue
        inlineImages.push({
          cid,
          dataUrl: `data:${attachment.contentType};base64,${Buffer.from(content).toString('base64')}`,
        })
      }

      // 	ext can be present but empty (an empty text/plain alternative beside a
      // real HTML part); that must not hide the HTML's words from the reader and
      // the model.
      const html = typeof parsed.html === 'string' ? parsed.html : undefined
      const text = typeof parsed.text === 'string' && parsed.text.trim() !== '' ? parsed.text : toPlainText(html)

      return {
        text,
        html,
        inlineImages,
        attachments: (parsed.attachments ?? []).map((attachment) => ({
          filename: attachment.filename,
          size: attachment.size,
          contentType: attachment.contentType,
        })),
      }
    } catch {
      return undefined
    } finally {
      try {
        await client.logout()
      } catch {
        // ignore
      }
    }
  }

  async function resolveHost(hostname) {
    const records = await lookup(hostname, { all: true, verbatim: true })
    return records.map((record) => record.address)
  }

  return { imapFactory, readBody, resolveHost }
}
