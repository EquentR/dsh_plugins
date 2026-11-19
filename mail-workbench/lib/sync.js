/**
 * The sync engine: one inbox, pulled in batches, with a cursor that survives
 * restarts.
 *
 * Two rules shape this module:
 *
 * - One account never runs two syncs at once. A second `sync.start` while a run
 *   is live is a conflict, not a queue entry.
 * - The cursor only advances on a successful run. A failure leaves the index and
 *   the cursor exactly where they were, so the next attempt resumes cleanly.
 */

import { AppError, ERROR_CODES } from './errors.js'

const INBOX = 'INBOX'
const BATCH_SIZE = 50

/** Failures where retrying cannot help. */
function isTerminal(error) {
  if (error?.authenticationFailed === true) return true
  if (error?.code === ERROR_CODES.badRequest || error?.code === ERROR_CODES.denied) return true
  return false
}

/**
 * @param {{ store: object, accounts: () => object[], readPassword: (id: string) => Promise<string|undefined>,
 *           clientFactory: (input: object) => object, batchSize?: number, now?: () => Date }} deps
 */
export function createSyncService({
  store,
  accounts,
  readPassword,
  clientFactory,
  batchSize = BATCH_SIZE,
  now = () => new Date(),
  backoff = { attempts: 3, baseMs: 2000, maxMs: 60000 },
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  if (!store) throw new TypeError('store is required')
  if (typeof accounts !== 'function') throw new TypeError('accounts is required')
  if (typeof readPassword !== 'function') throw new TypeError('readPassword is required')
  if (typeof clientFactory !== 'function') throw new TypeError('clientFactory is required')

  const size = Math.max(1, Number(batchSize) || BATCH_SIZE)
  const maxAttempts = Math.max(1, Number(backoff?.attempts) || 3)
  const baseMs = Math.max(1, Number(backoff?.baseMs) || 2000)
  const maxMs = Math.max(baseMs, Number(backoff?.maxMs) || 60000)

  /** accountId → { state, error, done, total, startedAt } */
  const runs = new Map()
  /** accountId → Promise of the in-flight run */
  const inflight = new Map()

  function findAccount(accountId) {
    const found = accounts().find((candidate) => candidate.id === accountId)
    if (found === undefined || found.enabled === false) {
      throw new AppError(ERROR_CODES.notFound, 'no such active account')
    }
    return found
  }

  function stateOf(accountId) {
    const run = runs.get(accountId)
    const folder = store.getFolder(accountId, INBOX)
    return {
      accountId,
      state: inflight.has(accountId) ? 'running' : 'idle',
      progress: run?.progress ?? { done: 0, total: null },
      lastSyncAt: folder?.lastSyncAt ?? null,
      error: run?.error ?? null,
      phase: run?.phase ?? null,
    }
  }

  /**
   * Connect with bounded exponential backoff.
   *
   * Only *transient* failures are retried. A rejected credential is terminal for
   * this run: the password will not have changed in two seconds, and retrying it
   * is how an account gets locked out.
   */
  async function connectWithRetry({ clientFactory, account, password }) {
    let lastError
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      let client
      try {
        client = await clientFactory({ account, password })
        await client.connect()
        return client
      } catch (error) {
        lastError = error
        try {
          client?.close?.()
        } catch {
          // ignore
        }
        if (isTerminal(error) || attempt === maxAttempts) break
        await sleep(Math.min(baseMs * 2 ** (attempt - 1), maxMs))
      }
    }
    throw lastError
  }

  async function runOnce(accountId) {
    const run = { error: null, progress: { done: 0, total: null }, phase: 'connecting' }
    runs.set(accountId, run)

    let client
    try {
      const account = findAccount(accountId)
      const password = await readPassword(accountId)
      if (typeof password !== 'string' || password === '') {
        throw new AppError(ERROR_CODES.badRequest, 'no stored credential for this account')
      }

      // The transport builds its client lazily (the IMAP library is an optional
      // runtime dependency), so the factory is awaited.
      client = await connectWithRetry({ clientFactory, account, password })
      await client.login()

      // The mailbox must be opened before anything is read from it: `status()`
      // does not select, and FETCH without SELECT fails with NoMailboxSelected.
      await client.select(INBOX)

      run.phase = 'syncing'
      const meta = await client.status(INBOX)
      const uidValidity = Number(meta.uidValidity)
      const uidNext = Number(meta.uidNext)

      const existing = store.getFolder(accountId, INBOX)
      const sameValidity = existing !== undefined && existing.uidValidity === uidValidity
      const startFrom = sameValidity ? existing.highestSyncedUid + 1 : 1

      if (!sameValidity && existing !== undefined) {
        store.resetFolder(accountId, INBOX, uidValidity)
      }

      store.upsertFolder(accountId, {
        path: INBOX,
        name: INBOX,
        specialUse: 'inbox',
        uidValidity,
        highestSyncedUid: sameValidity ? existing.highestSyncedUid : 0,
        highestModseq: sameValidity ? existing.highestModseq ?? null : null,
        lastSyncAt: sameValidity ? existing.lastSyncAt ?? null : null,
      })

      await pullRange({ client, store, accountId, run, from: startFrom, to: uidNext - 1, size })

      run.phase = 'reconciling'
      // An empty folder has nothing to reconcile, and asking a server to FETCH
      // an empty range is a needless way for a whole sync to fail.
      const exists = Number(meta.messages)
      const modseq = exists === 0
        ? null
        : await reconcile({ client, store, accountId, uidValidity, uidNext, run })

      store.upsertFolder(accountId, {
        path: INBOX,
        name: INBOX,
        specialUse: 'inbox',
        uidValidity,
        highestSyncedUid: Math.max(uidNext - 1, startFrom - 1),
        highestModseq: modseq ?? (sameValidity ? existing?.highestModseq ?? null : null),
        lastSyncAt: now().toISOString(),
      })

      run.phase = 'idle'
    } catch (error) {
      // Keep the real reason. Collapsing it to "sync failed" is what made an
      // entire failed sync look like a button that does nothing.
      const reason = error instanceof AppError && error.exposed
        ? error.message
        : `${error?.code === undefined ? '' : `${error.code}: `}${error?.message ?? String(error)}`
      run.error = reason === '' ? 'sync failed' : reason
      run.phase = 'idle'
      try {
        store.appendAudit({
          at: now().toISOString(),
          accountId,
          folder: INBOX,
          uid: 0,
          action: 'sync-failed',
          fields: [],
          model: null,
          route: null,
          note: run.error,
        })
      } catch {
        // Recording the failure must never mask it.
      }
      if (error instanceof AppError) throw error
    } finally {
      try {
        await client?.logout?.()
      } catch {
        // ignore
      }
      try {
        client?.close?.()
      } catch {
        // ignore
      }
    }
  }

  async function pullRange({ client, store, accountId, run, from, to, size: chunk }) {
    if (to < from) return

    let cursor = from
    while (cursor <= to) {
      const end = Math.min(cursor + chunk - 1, to)
      const mails = await client.fetchRange(cursor, end)
      if (Array.isArray(mails) && mails.length > 0) {
        store.upsertMails(accountId, INBOX, mails, { uidValidity: store.getFolder(accountId, INBOX)?.uidValidity ?? 1 })
      }
      run.progress.done += end - cursor + 1
      run.progress.total = to - from + 1
      cursor = end + 1
    }
  }

  /**
   * Bring flags and deletions back in line with the server.
   *
   * Looking at `uidNext` alone only ever reveals *new* mail: a message read or
   * deleted in another client changes no cursor. Two branches cover that:
   * CONDSTORE's `CHANGEDSINCE` when the server offers it, and a comparison of
   * the local UID set against the server's inside the sync window otherwise.
   *
   * @returns {Promise<number|null>} the highest modseq to persist, when known.
   */
  async function reconcile({ client, store, accountId, uidValidity, uidNext, run }) {
    run.phase = 'reconciling'

    const supportsCondstore = client.capabilities instanceof Set && client.capabilities.has('CONDSTORE')
    const folder = store.getFolder(accountId, INBOX)
    const hasBoundary = folder !== undefined && folder.uidValidity === uidValidity

    if (supportsCondstore && hasBoundary && typeof client.fetchFlagsChangedSince === 'function') {
      const since = folder.highestModseq ?? 0
      const changed = await client.fetchFlagsChangedSince(since)
      for (const entry of Array.isArray(changed) ? changed : []) {
        store.setFlags(accountId, INBOX, Number(entry.uid), entry.flags ?? [])
      }
      const meta = await client.status(INBOX)
      return Number.isInteger(meta.highestModseq) ? meta.highestModseq : null
    }

    // Periodic reconciliation: the server's UID set is the truth about what
    // exists; a UID that vanished was deleted or moved away.
    if (typeof client.listUids !== 'function') return null

    const remoteUids = new Set((await client.listUids()).map(Number))
    if (remoteUids.size === 0 && uidNext <= 1) return null

    const localUids = store.listUids(accountId, INBOX)
    const gone = localUids.filter((uid) => !remoteUids.has(uid))
    if (gone.length > 0) store.deleteMails(accountId, INBOX, gone)

    if (typeof client.fetchFlags === 'function') {
      const flags = await client.fetchFlags()
      for (const entry of Array.isArray(flags) ? flags : []) {
        if (remoteUids.has(Number(entry.uid))) {
          store.setFlags(accountId, INBOX, Number(entry.uid), entry.flags ?? [])
        }
      }
    }

    return null
  }

  async function start({ accountId } = {}) {
    findAccount(accountId)
    if (inflight.has(accountId)) {
      throw new AppError(ERROR_CODES.conflict, 'a sync is already running for this account')
    }

    const promise = runOnce(accountId).finally(() => {
      inflight.delete(accountId)
    })
    inflight.set(accountId, promise)
    // The run continues in the background; a failure is recorded on the status.
    void promise.catch(() => {})

    return { started: true, accountId }
  }

  async function status({ accountId } = {}) {
    findAccount(accountId)
    return stateOf(accountId)
  }

  /** Await every in-flight run. Used by tests and by plugin teardown. */
  async function settle() {
    await Promise.allSettled([...inflight.values()])
  }

  return {
    ops: {
      'sync.start': start,
      'sync.status': status,
    },
    settle,
    isRunning: (accountId) => inflight.has(accountId),
  }
}
