/**
 * Mail Workbench — Host half.
 *
 * One Loader row, one shared Fetch route, one dispatcher. Everything the plugin
 * can do is reachable through `connection.fetch.register`; nothing is exposed on
 * a bare `webServer` route, because those carry no request policy of their own.
 *
 * The plugin is read-only: no code path in this package sends mail, appends to a
 * mailbox, or flags a message on the server.
 */

import { createDispatcher } from './lib/dispatch.js'
import { createAccountService } from './lib/accounts.js'
import { createPrivacyService } from './lib/privacy.js'
import { createDiagnoseService } from './lib/diagnose.js'
import { createSyncService } from './lib/sync.js'
import { createIndexStore } from './lib/store.js'
import { createMailService, ASSET_PATH as MAIL_ASSET_PATH } from './lib/mails.js'
import { createAnalyzeService } from './lib/analyze.js'
import { createTodoService } from './lib/todos.js'
import { createAssetService, ASSET_PATH as PROXY_ASSET_PATH, toAssetResponse, toAssetErrorResponse } from './lib/assets.js'
import { createTransport } from './lib/transport.js'
import { createSyncScheduler } from './lib/scheduler.js'
import { resolveModelRoute, readSavedRoute, createModelService } from './lib/model.js'
import { resolveIndexPath, resolvePluginDataDir, dshHomeFromEnv } from './lib/paths.js'
import { createPersistStore } from './lib/persist.js'
import { createCarrierHandler } from './lib/route.js'

import { join } from 'node:path'
import { mkdirSync } from 'node:fs'

export const name = 'mail-workbench'

export const inject = ['connection', 'storageDomain', 'credentials', 'llm', 'timer']

/**
 * Configuration is read straight off the Loader row, deliberately without a
 * schemastery schema.
 *
 * `@deepseek-ai/schemastery` does not resolve from this package's own directory
 * in the running profile, and an unresolvable import makes the whole row fail to
 * activate — far worse than an unrendered settings form. The trade-off: the
 * Plugins page shows no fields, and `enabled` is changed in the patch.
 *
 * `enabled` defaults to false: this plugin opens IMAP connections and spends
 * model quota, so it stays inert until the user turns it on (ADR-0002).
 */
function configOf(config = {}) {
  return {
    enabled: config.enabled === true,
    indexPath: typeof config.indexPath === 'string' ? config.indexPath : '',
    batchSize: Number.isInteger(config.batchSize) ? config.batchSize : 50,
    syncIntervalMs: Number.isInteger(config.syncIntervalMs) ? config.syncIntervalMs : 300000,
    maxInputChars: Number.isInteger(config.maxInputChars) ? config.maxInputChars : 12000,
    provider: typeof config.provider === 'string' ? config.provider : '',
    model: typeof config.model === 'string' ? config.model : '',
    allowPrivateImages: config.allowPrivateImages === true,
    maxImageBytes: Number.isInteger(config.maxImageBytes) ? config.maxImageBytes : 8 * 1024 * 1024,
  }
}

export const ASSET_PATH = PROXY_ASSET_PATH

/** The endpoint name this plugin owns on the shared `/api` channel. */
export const RPC_CHANNEL = 'mail-workbench'

/** The route path including the `/api` mount; a bare path is rejected by the carrier. */
export const RPC_PATH = '/api/mail-workbench'

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}
/** Domain name for the authoritative, small records. */
const DOMAIN = {
  name: 'mail-workbench',
  version: 1,
  tables: {
    accounts: { valueSchema: undefined },
  },
}

export function apply(ctx, rawConfig = {}) {
  const config = configOf(rawConfig)
  if (config.enabled !== true) {
    // The row is inert until the user turns it on: no connection, no timer,
    // no model quota spent.
    return
  }

  const dataDir = resolvePluginDataDir({ dshHome: dshHomeFromEnv(process.env) })
  // First run: the plugin directory does not exist yet, and neither SQLite nor
  // the record files create their parent.
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })

  const store = createIndexStore({
    path: resolveIndexPath({ configured: config.indexPath, dshHome: dshHomeFromEnv(process.env) }),
  })
  ctx.effect(() => () => store.close(), 'mail workbench index')

  // The small authoritative records live in their own files: `storageDomain`
  // needs a zod schema this plugin cannot obtain here (ADR-0005), and losing the
  // account list on restart is not acceptable.
  const accountTable = createPersistStore({ path: join(dataDir, 'accounts.json') })
  const privacyTable = createPersistStore({ path: join(dataDir, 'privacy.json') })
  const todoTable = createPersistStore({ path: join(dataDir, 'todos.json') })
  const modelTable = createPersistStore({ path: join(dataDir, 'model.json') })
  ctx.effect(() => () => {
    void modelTable.close()
    void accountTable.close()
    void privacyTable.close()
    void todoTable.close()
  }, 'mail workbench records')

  const accounts = createAccountService({
    table: accountTable,
    credentials: ctx.credentials,
    // ADR-0004: an account's local index must go with the account.
    onDeleted: (id) => store.deleteAccount(id),
  })
  const privacy = createPrivacyService({ table: privacyTable })
  const todos = createTodoService({ table: todoTable })

  const transport = createTransport({ config, readPassword: accounts.readPassword })
  const diagnose = createDiagnoseService({
    imapFactory: transport.imapFactory,
    resolvePassword: accounts.readPassword,
  })
  const sync = createSyncService({
    store,
    accounts: accounts.activeAccounts,
    readPassword: accounts.readPassword,
    clientFactory: transport.imapFactory,
    batchSize: config.batchSize,
  })

  const mails = createMailService({
    store,
    accounts: accounts.activeAccounts,
    readBody: transport.readBody,
    todos,
  })

  const analyze = createAnalyzeService({
    store,
    privacy,
    accounts: accounts.activeAccounts,
    llm: ctx.llm,
    readBody: transport.readBody,
    modelFor: () => resolveModelRoute(ctx, config, readSavedRoute(modelTable)),
    maxInputChars: config.maxInputChars,
  })

  const model = createModelService({
    table: modelTable,
    llm: ctx.llm,
    effective: () => resolveModelRoute(ctx, config, readSavedRoute(modelTable)),
  })

  const assets = createAssetService({
    isAdmitted: () => true,
    resolveHost: transport.resolveHost,
    fetchImpl: globalThis.fetch,
    allowPrivate: config.allowPrivateImages === true,
    maxBytes: config.maxImageBytes,
  })

  const dispatcher = createDispatcher({
    ops: {
      ...accounts.ops,
      ...privacy.ops,
      ...diagnose.ops,
      ...sync.ops,
      ...mails.ops,
      ...analyze.ops,
      ...model.ops,
      ...todos.ops,
      ...assets.ops,
    },
  })

  // Periodic sync: `timer` is a declared dependency, and a workbench that only
  // syncs on a button is one the user forgets to press.
  const scheduler = createSyncScheduler({
    accounts: accounts.activeAccounts,
    isRunning: sync.isRunning,
    startSync: (accountId) => {
      void sync.ops['sync.start']({ accountId }).catch(() => {})
    },
    intervalMs: config.syncIntervalMs,
    logger: ctx.logger,
  })
  scheduler.start()
  ctx.effect(() => () => scheduler.stop(), 'mail workbench periodic sync')

  // Business RPC rides the shared `/api` channel: `connection.rpc.call('/api',
  // 'mail-workbench', payload)` reaches this exact route.
  //
  // The path must carry the `/api` mount (a bare "/mail-workbench" is rejected as
  // an invalid exact route), and the route owns the CARRIER envelope, because an
  // exact route is reached before the shared channel's own envelope layer.
  const rpcRoute = {
    path: RPC_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: createCarrierHandler({ dispatch: dispatcher }),
  }

  ctx.effect(() => ctx.connection.fetch.register(rpcRoute), 'mail workbench rpc')

  // The asset route answers with the image itself: `<img src>` cannot read a
  // JSON envelope. It stays a GET so the browser can load it, and every request
  // still goes through the same SSRF checks as `asset.fetch`.
  ctx.effect(() => ctx.connection.fetch.register({
    path: MAIL_ASSET_PATH,
    methods: ['GET'],
    fetch: async (request) => {
      const url = new URL(request.url)
      const target = url.searchParams.get('u') ?? ''
      try {
        const result = await assets.ops['asset.fetch']({ url: target })
        return toAssetResponse(result)
      } catch (error) {
        return toAssetErrorResponse(error)
      }
    },
  }), 'mail workbench asset')

  return { dispatcher }
}

