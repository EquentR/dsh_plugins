/**
 * Which provider/model (and reasoning effort) an analysis run uses.
 *
 * Precedence, highest first:
 *   1. the choice the user saved in the panel (`model.put`),
 *   2. the `provider`/`model` override in the patch row,
 *   3. the user's default model selection in DSH.
 *
 * Following the DSH default means switching it there also switches what reads
 * mail; a saved choice exists for people who want a cheaper model for this.
 */

import { AppError, ERROR_CODES } from './errors.js'

export const MODEL_KEY = 'route'

function complete(route) {
  return route !== null && typeof route === 'object'
    && typeof route.provider === 'string' && route.provider !== ''
    && typeof route.model === 'string' && route.model !== ''
}

/** What the panel saved, or undefined. Pure and tolerant of a damaged record. */
export function readSavedRoute(table) {
  const stored = table?.get?.(MODEL_KEY)
  if (!complete(stored)) return undefined
  const route = { provider: stored.provider, model: stored.model }
  if (typeof stored.reasoningEffort === 'string' && stored.reasoningEffort !== '') route.reasoningEffort = stored.reasoningEffort
  return route
}

export function resolveModelRoute(ctx, config = {}, saved) {
  if (complete(saved)) return { ...saved }

  if (typeof config.provider === 'string' && config.provider !== ''
    && typeof config.model === 'string' && config.model !== '') {
    return { provider: config.provider, model: config.model }
  }

  try {
    const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
    if (selection !== undefined && typeof selection.provider === 'string' && typeof selection.model === 'string') {
      return { provider: selection.provider, model: selection.model }
    }
  } catch {
    // No selection service, or no selection yet.
  }

  return undefined
}

function badRequest(message) {
  return new AppError(ERROR_CODES.badRequest, message)
}

/**
 * The panel's view of the model choice: what is in effect, and what could be
 * chosen. Listing asks the `llm` service only for provider/model metadata; no
 * model is called.
 */
export function createModelService({ table, llm, effective } = {}) {
  if (!table) throw new TypeError('table is required')
  if (typeof effective !== 'function') throw new TypeError('effective is required')

  function providers() {
    try {
      return typeof llm?.listProviders === 'function'
        ? llm.listProviders().map((entry) => ({ id: entry.id, name: entry.name ?? entry.id }))
        : []
    } catch {
      return []
    }
  }

  async function infoOf(provider, model) {
    if (typeof llm?.resolveModelInfo !== 'function') return undefined
    try {
      return await llm.resolveModelInfo(provider, model)
    } catch {
      return undefined
    }
  }

  function effortsOf(info) {
    const reasoning = info?.reasoning
    return {
      efforts: Array.isArray(reasoning?.efforts)
        ? reasoning.efforts.map((entry) => ({ id: entry.id, name: entry.name ?? entry.id, description: entry.description ?? null }))
        : [],
      defaultEffort: reasoning?.defaultEffort ?? null,
    }
  }

  async function get() {
    const saved = readSavedRoute(table) ?? null
    const route = effective() ?? null
    return {
      saved,
      effective: route,
      source: saved !== null ? 'saved' : (route !== null ? 'default' : 'none'),
      providers: providers(),
    }
  }

  async function models({ provider } = {}) {
    if (typeof provider !== 'string' || provider === '') throw badRequest('provider is required')
    if (typeof llm?.listModels !== 'function') return { models: [] }
    try {
      const list = await llm.listModels(provider)
      return { models: list.map((entry) => ({ id: entry.id, name: entry.name ?? entry.id })) }
    } catch {
      // A provider that cannot list its models still accepts a typed id.
      return { models: [] }
    }
  }

  async function efforts({ provider, model } = {}) {
    if (typeof provider !== 'string' || provider === '' || typeof model !== 'string' || model === '') {
      throw badRequest('provider and model are required')
    }
    return effortsOf(await infoOf(provider, model))
  }

  async function put({ provider, model, reasoningEffort, clear } = {}) {
    if (clear === true) {
      await table.delete(MODEL_KEY)
      return { saved: null, effective: effective() ?? null }
    }

    if (typeof provider !== 'string' || provider === '') throw badRequest('provider is required')
    if (typeof model !== 'string' || model.trim() === '') throw badRequest('model is required')
    if (providers().length > 0 && !providers().some((entry) => entry.id === provider)) {
      throw badRequest('that provider is not registered')
    }

    let effort
    if (typeof reasoningEffort === 'string' && reasoningEffort !== '') {
      const known = effortsOf(await infoOf(provider, model.trim())).efforts
      // An unknown effort would be rejected by the provider on every run.
      if (!known.some((entry) => entry.id === reasoningEffort)) throw badRequest('that model does not offer this reasoning effort')
      effort = reasoningEffort
    }

    const record = {
      provider,
      model: model.trim(),
      ...(effort === undefined ? {} : { reasoningEffort: effort }),
      updatedAt: new Date().toISOString(),
    }
    await table.put(MODEL_KEY, record)
    return { saved: readSavedRoute(table) ?? null, effective: effective() ?? null }
  }

  return {
    ops: {
      'model.get': get,
      'model.models': models,
      'model.efforts': efforts,
      'model.put': put,
    },
  }
}
