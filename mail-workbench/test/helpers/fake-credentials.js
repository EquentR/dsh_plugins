/**
 * A credential store double with the two properties the account service
 * depends on: records are keyed by `mail-workbench/<accountId>` and a write can
 * be made to fail so the service's rollback path is testable.
 */

export function fakeCredentials({ failWrite = false } = {}) {
  const records = new Map()
  const writes = []

  return {
    writes,
    get: (key) => records.get(key),
    async readRecord(key) {
      const value = records.get(key)
      return value === undefined ? undefined : { kind: 'api-key', key: value }
    },
    async modifyRecord(key, mutate) {
      if (failWrite) throw new Error('credential backend unavailable')
      const current = records.has(key) ? { kind: 'api-key', key: records.get(key) } : undefined
      const next = await mutate(current)
      if (next === undefined) {
        records.delete(key)
      } else {
        records.set(key, next.key)
        writes.push(key)
      }
      return next
    },
    async deleteRecord(key) {
      records.delete(key)
    },
  }
}
