/**
 * A small durable key/value file for the records that must survive a restart.
 *
 * This exists because `storageDomain` needs a zod schema the plugin cannot
 * obtain in this environment (see ADR-0005). It is deliberately narrow: values
 * are small JSON documents, reads are served from memory, and every write
 * republishes the whole file atomically.
 *
 * It is *not* an index — mail volume belongs in SQLite.
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { rename, writeFile } from 'node:fs/promises'

export const PERSIST_VERSION = 1

function emptyState() {
  return { version: PERSIST_VERSION, rows: {} }
}

/**
 * Read the file, tolerating corruption.
 *
 * A corrupt or future-versioned file must not stop the Host from starting: the
 * plugin would take the whole profile down with it. Corrupt content is moved
 * aside so a human can look at it, and the plugin starts empty.
 */
function loadState(path) {
  if (!existsSync(path)) return emptyState()

  let raw
  try {
    raw = readFileSync(path, 'utf8')
  } catch {
    return emptyState()
  }

  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    try {
      renameSync(path, `${path}.corrupt`)
    } catch {
      // If it cannot be moved aside it is left as-is; the next write replaces it.
    }
    return emptyState()
  }

  if (parsed === null || typeof parsed !== 'object' || parsed.version !== PERSIST_VERSION) {
    if (typeof parsed?.version === 'number' && parsed.version > PERSIST_VERSION) {
      try {
        renameSync(path, `${path}.future`)
      } catch {
        // ignore
      }
    }
    return emptyState()
  }

  const rows = parsed.rows !== null && typeof parsed.rows === 'object' && !Array.isArray(parsed.rows)
    ? parsed.rows
    : {}

  return { version: PERSIST_VERSION, rows: { ...rows } }
}

export function createPersistStore({ path } = {}) {
  if (typeof path !== 'string' || path === '') throw new Error('path is required')

  let state = loadState(path)
  // Writes are serialised: two overlapping publishes could otherwise land out of
  // order and lose the newer one.
  let queue = Promise.resolve()

  function snapshot() {
    return JSON.stringify({ version: PERSIST_VERSION, rows: state.rows }, null, 2)
  }

  function publish() {
    const body = snapshot()
    const temporary = `${path}.tmp`
    queue = queue.then(async () => {
      await writeFile(temporary, body, 'utf8')
      await rename(temporary, path)
    }).catch(() => {
      // A failed publish leaves memory authoritative; the next write retries.
    })
    return queue
  }

  return {
    get: (key) => state.rows[key],
    entries: () => Object.entries(state.rows),
    get size() {
      return Object.keys(state.rows).length
    },
    async put(key, value) {
      state.rows[key] = value
      await publish()
    },
    async delete(key) {
      const existed = Object.hasOwn(state.rows, key)
      delete state.rows[key]
      if (existed) await publish()
      return existed
    },
    async close() {
      await queue
    },
    /** Test seam: write synchronously, used when a caller must not await. */
    putSync(key, value) {
      state.rows[key] = value
      writeFileSync(`${path}.tmp`, snapshot(), 'utf8')
      renameSync(`${path}.tmp`, path)
    },
  }
}
