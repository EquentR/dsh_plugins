/**
 * Periodic sync.
 *
 * A mail workbench that only syncs when the user presses a button is a workbench
 * the user forgets to press. This ticks on an interval, skips accounts that are
 * already running, and never lets one account's failure stop the others.
 *
 * The timer is injected so the scheduling logic can be tested without waiting.
 */

const DEFAULT_INTERVAL_MS = 5 * 60 * 1000

export function createSyncScheduler({
  accounts,
  isRunning = () => false,
  startSync,
  intervalMs = DEFAULT_INTERVAL_MS,
  setInterval: setIntervalImpl = setInterval,
  clearInterval: clearIntervalImpl = clearInterval,
  logger,
} = {}) {
  if (typeof accounts !== 'function') throw new TypeError('accounts is required')
  if (typeof startSync !== 'function') throw new TypeError('startSync is required')

  let handle = null

  function tick() {
    let candidates = []
    try {
      candidates = (accounts() ?? []).filter((account) => account?.enabled !== false)
    } catch (error) {
      logger?.warn?.('mail-workbench: could not list accounts for the periodic sync')
      return
    }

    for (const account of candidates) {
      try {
        if (isRunning(account.id) === true) continue
        startSync(account.id)
      } catch {
        // One account failing to start must not skip the rest, and must not
        // surface as an unhandled rejection on the timer.
        logger?.warn?.('mail-workbench: periodic sync could not start for one account')
      }
    }
  }

  function start() {
    if (handle !== null) return
    handle = setIntervalImpl(tick, intervalMs)
  }

  function stop() {
    if (handle === null) return
    clearIntervalImpl(handle)
    handle = null
  }

  return { tick, start, stop, isRunning: () => handle !== null }
}
