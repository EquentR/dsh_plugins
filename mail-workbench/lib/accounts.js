/**
 * Account configuration: the row the user edits, and the credential that must
 * never travel with it.
 *
 * The row holds everything except the password. The password lives in the DSH
 * credential store under `mail-workbench/<accountId>`, and every response is
 * scrubbed of it before it leaves this module.
 */

import { randomUUID } from 'node:crypto'

import { certificateFingerprint } from './fingerprint.js'

import { AppError, ERROR_CODES } from './errors.js'

export const USERNAME_FORMATS = Object.freeze(['domain', 'upn'])

/** How the account decides to trust the server's certificate. */
export const SECURITY_MODES = Object.freeze({
  /** System trust store plus Node's bundled roots. The default. */
  systemCa: 'system-ca',
  /** Exactly the certificate the user pinned, nothing else. */
  pinned: 'pinned',
  /** No verification at all. The escape hatch; always reported as risky. */
  insecure: 'insecure',
})

const MAX_SYNC_RANGE_DAYS = 3650
const ADDRESS_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u
const PEM_PATTERN = /-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----/u

export function credentialKey(accountId) {
  return `mail-workbench/${accountId}`
}

/** SHA-256 over the certificate's DER bytes, hex. Used for display and pinning. */


function badRequest(message) {
  return new AppError(ERROR_CODES.badRequest, message)
}

function requiredString(value, field) {
  if (typeof value !== 'string' || value.trim() === '') throw badRequest(`${field} is required`)
  return value.trim()
}

function port(value, field) {
  const parsed = typeof value === 'string' && /^\d+$/u.test(value.trim()) ? Number(value.trim()) : value
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw badRequest(`${field} must be a port from 1 through 65535`)
  }
  return parsed
}

function syncRange(value) {
  if (value === undefined || value === null) return 30
  const parsed = typeof value === 'string' && /^\d+$/u.test(value.trim()) ? Number(value.trim()) : value
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_SYNC_RANGE_DAYS) {
    throw badRequest(`syncRangeDays must be an integer from 1 through ${MAX_SYNC_RANGE_DAYS}`)
  }
  return parsed
}

function normalizeInput(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw badRequest('account must be an object')
  }

  const address = requiredString(input.address, 'address')
  if (!ADDRESS_PATTERN.test(address)) throw badRequest('address is not an email address')

  const security = input.security ?? SECURITY_MODES.systemCa
  if (!Object.values(SECURITY_MODES).includes(security)) {
    throw badRequest(`security must be one of ${Object.values(SECURITY_MODES).join(', ')}`)
  }

  const usernameFormat = input.usernameFormat ?? 'domain'
  if (!USERNAME_FORMATS.includes(usernameFormat)) {
    throw badRequest(`usernameFormat must be one of ${USERNAME_FORMATS.join(', ')}`)
  }

  const pinnedCertificate = input.pinnedCertificate
  if (security === SECURITY_MODES.pinned) {
    if (typeof pinnedCertificate !== 'string' || !PEM_PATTERN.test(pinnedCertificate)) {
      throw badRequest('a pinned account needs the PEM certificate it pins')
    }
  }

  // Only four things are genuinely required: the address, one mail server, a
  // username and a password. Everything else has the value almost every
  // account wants, so hiding it behind "advanced options" cannot produce an
  // unsaveable form.
  const imapHost = requiredString(input.imapHost, 'imapHost')
  const smtpHost = typeof input.smtpHost === 'string' && input.smtpHost.trim() !== ''
    ? input.smtpHost.trim()
    : imapHost
  const label = typeof input.label === 'string' && input.label.trim() !== ''
    ? input.label.trim()
    : address

  return {
    label,
    address,
    imapHost,
    imapPort: input.imapPort === undefined ? 993 : port(input.imapPort, 'imapPort'),
    smtpHost,
    smtpPort: input.smtpPort === undefined ? 587 : port(input.smtpPort, 'smtpPort'),
    username: requiredString(input.username, 'username'),
    usernameFormat,
    security,
    pinnedCertificate: security === SECURITY_MODES.pinned ? pinnedCertificate.trim() : undefined,
    syncRangeDays: syncRange(input.syncRangeDays),
    aiEnabled: input.aiEnabled !== false,
  }
}

/** What the Client is allowed to see. The password is not part of it. */
function present(record) {
  const pinned = typeof record.pinnedCertificate === 'string' && record.pinnedCertificate !== ''
  return {
    id: record.id,
    label: record.label,
    address: record.address,
    imapHost: record.imapHost,
    imapPort: record.imapPort,
    smtpHost: record.smtpHost,
    smtpPort: record.smtpPort,
    username: record.username,
    usernameFormat: record.usernameFormat,
    security: record.security,
    pinnedCertificateFingerprint: pinned ? certificateFingerprint(record.pinnedCertificate) : null,
    riskyTrust: record.security === SECURITY_MODES.insecure,
    syncRangeDays: record.syncRangeDays,
    aiEnabled: record.aiEnabled,
    enabled: record.enabled !== false,
    hasPassword: record.hasPassword === true,
  }
}

export function createAccountService({ table, credentials, onDeleted } = {}) {
  if (!table) throw new TypeError('table is required')
  if (!credentials) throw new TypeError('credentials is required')

  function load(id) {
    const record = table.get(id)
    if (record === undefined) throw new AppError(ERROR_CODES.notFound, 'no such account')
    return record
  }

  async function save({ account, password: password } = {}) {
    const normalized = normalizeInput(account)
    const id = typeof account.id === 'string' && account.id !== '' ? account.id : randomUUID()
    const existing = typeof account.id === 'string' && account.id !== '' ? table.get(account.id) : undefined

    const hasNewPassword = typeof password === 'string' && password !== ''
    const hasStoredPassword = existing?.hasPassword === true
    if (!hasNewPassword && !hasStoredPassword) {
      throw badRequest('a password is required the first time an account is saved')
    }

    if (hasNewPassword) {
      // Write the credential first: if this fails, nothing was persisted.
      await credentials.modifyRecord(credentialKey(id), async () => ({ kind: 'api-key', key: password }))
    }

    const record = {
      ...normalized,
      id,
      enabled: existing?.enabled !== false,
      hasPassword: true,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    try {
      await table.put(id, record)
    } catch (error) {
      if (hasNewPassword && !existing) await credentials.deleteRecord?.(credentialKey(id))
      throw error
    }

    return { account: present(record) }
  }

  async function list() {
    const accounts = []
    for (const [, record] of table.entries()) accounts.push(present(record))
    accounts.sort((a, b) => a.label.localeCompare(b.label))
    return { accounts }
  }

  async function disable({ id, disabled } = {}) {
    const record = load(id)
    const next = { ...record, enabled: disabled !== true, updatedAt: new Date().toISOString() }
    await table.put(id, next)
    return { account: present(next) }
  }

  async function remove({ id } = {}) {
    load(id)
    await credentials.deleteRecord(credentialKey(id))
    await table.delete(id)
    // ADR-0004: deleting an account must also drop its local index and cursors,
    // otherwise the index keeps mails whose credential no longer exists.
    if (typeof onDeleted === 'function') await onDeleted(id)
    return { id }
  }

  /** Active accounts, for the sync engine. Never includes the password. */
  function activeAccounts() {
    const active = []
    for (const [, record] of table.entries()) if (record.enabled !== false) active.push(record)
    return active
  }

  return {
    ops: {
      'accounts.list': list,
      'accounts.save': save,
      'accounts.disable': disable,
      'accounts.delete': remove,
    },
    activeAccounts,
    readPassword: async (id) => {
      const record = await credentials.readRecord(credentialKey(id))
      return record?.kind === 'api-key' ? record.key : undefined
    },
  }
}
