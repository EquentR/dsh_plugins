/**
 * A `KvTable`-shaped in-memory table for tests.
 *
 * It mirrors the observable contract of `storageDomain`'s table (get, put,
 * entries, size, delete) so the account service can be tested without standing
 * up a storage backend.
 */

export function memoryTable() {
  const rows = new Map()

  return {
    get: (key) => rows.get(key),
    entries: () => rows.entries(),
    keys: () => rows.keys(),
    get size() {
      return rows.size
    },
    put: async (key, value) => {
      rows.set(key, value)
    },
    delete: async (key) => rows.delete(key),
    deleteMany: async (keys) => {
      let removed = 0
      for (const key of keys) if (rows.delete(key)) removed += 1
      return removed
    },
    update: async (key, fn) => {
      const next = fn(rows.get(key))
      rows.set(key, next)
      return next
    },
  }
}
