/**
 * Where the plugin keeps its index.
 *
 * The index is the difference between "this plugin has data after a restart" and
 * "this plugin silently loses everything". So the default is a real file under
 * the DSH home, and a missing home is an error rather than a quiet in-memory
 * fallback — an in-memory index is only ever reached when someone asks for it.
 */

import { join } from 'node:path'

export const PLUGIN_ID = 'mail-workbench'

export function resolvePluginDataDir({ dshHome } = {}) {
  if (typeof dshHome !== 'string' || dshHome.trim() === '') {
    throw new Error('DSH home is not known, so the plugin data directory cannot be resolved')
  }
  return join(dshHome, 'plugins', PLUGIN_ID)
}

export function resolveIndexPath({ configured, dshHome } = {}) {
  if (typeof configured === 'string' && configured.trim() !== '') return configured.trim()
  return join(resolvePluginDataDir({ dshHome }), 'index.db')
}

/**
 * The DSH home, as this process sees it.
 *
 * `$DSH_HOME` is the deployment's own answer; falling back to `~/.dsh` matches
 * what the desktop install does.
 */
export function dshHomeFromEnv(env = {}) {
  if (typeof env.DSH_HOME === 'string' && env.DSH_HOME.trim() !== '') return env.DSH_HOME.trim()
  if (typeof env.USERPROFILE === 'string' && env.USERPROFILE.trim() !== '') return join(env.USERPROFILE.trim(), '.dsh')
  if (typeof env.HOME === 'string' && env.HOME.trim() !== '') return join(env.HOME.trim(), '.dsh')
  return undefined
}
