/**
 * A scripted IMAP/SMTP client factory for tests (seam B).
 *
 * Each scenario describes what the server does; the factory hands back a
 * client whose observable behaviour matches it. Tests assert on what the
 * product does with that behaviour, never on how the client is driven — the one
 * exception is the recorded `fetchRange` calls, which exist because "pull in
 * batches" is itself part of the product promise.
 */

export function fakeImapFactory(scenario = {}) {
  const {
    failAt = null,
    error: failure = null,
    mails = [],
    mailboxes = ['INBOX'],
    capabilities = [],
    uidValidity = 1,
    uidNext = null,
    highestModseq = null,
  } = scenario

  const calls = { connect: 0, login: 0, select: [], fetchRange: [], fetchFlags: 0, listUids: 0 }

  const nextUid = uidNext ?? (mails.length === 0 ? 1 : Math.max(...mails.map((mail) => mail.uid)) + 1)

  const client = {
    calls,
    async connect() {
      calls.connect += 1
      if (failAt === 'resolve') {
        throw Object.assign(failure ?? new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' })
      }
      if (failAt === 'connect') {
        throw failure ?? Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })
      }
      return true
    },
    capabilities: new Set(capabilities),
    async list() {
      return mailboxes.map((path) => ({ path, name: path, specialUse: path === 'INBOX' ? 'inbox' : null }))
    },
    async status(path) {
      return { path, uidValidity, uidNext: nextUid, highestModseq, messages: mails.length }
    },
    async login() {
      calls.login += 1
      if (failAt === 'login') {
        throw Object.assign(new Error('LOGIN failed'), { authenticationFailed: true })
      }
      return true
    },
    async select(path) {
      calls.select.push(path)
      if (failAt === 'select') throw Object.assign(new Error('SELECT failed'), { code: 'SELECT_FAILED' })
      return { path, exists: mails.length, uidValidity }
    },
    async fetchRange(startUid, endUid) {
      calls.fetchRange.push([startUid, endUid])
      if (failAt === 'fetchRange') throw Object.assign(new Error('FETCH failed'), { code: 'FETCH_FAILED' })
      return mails.filter((mail) => mail.uid >= startUid && mail.uid <= endUid)
    },
    async fetchAll() {
      return mails
    },
    async fetchFlags() {
      calls.fetchFlags += 1
      return mails.map((mail) => ({ uid: mail.uid, flags: mail.flags ?? [] }))
    },
    async listUids() {
      calls.listUids += 1
      return mails.map((mail) => mail.uid)
    },
    async logout() {
      return true
    },
    close() {
      return true
    },
  }

  return client
}

export function fakeSmtpFactory(scenario = {}) {
  const { failAt = null } = scenario
  return {
    async connect() {
      if (failAt === 'connect') throw Object.assign(new Error('SMTP connect failed'), { code: 'ECONNREFUSED' })
      return true
    },
    async login() {
      if (failAt === 'login') throw Object.assign(new Error('SMTP auth failed'), { authenticationFailed: true })
      return true
    },
    async logout() {
      return true
    },
    close() {
      return true
    },
  }
}
