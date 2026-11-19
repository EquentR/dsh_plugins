/**
 * Privacy rules: the keywords and scope the gate consults.
 *
 * A fresh install has the rules switched off, and switched-off rules make the
 * gate treat every mail as unchecked rather than cleared. That inversion is the
 * reason "no rules" cannot mean "send everything".
 */

import { AppError, ERROR_CODES } from './errors.js'

export const MATCH_SCOPES = Object.freeze(['subject', 'body', 'both'])
export const MAX_KEYWORDS = 200
export const RULES_KEY = 'rules'

const DEFAULT_RULES = Object.freeze({
  enabled: false,
  keywords: Object.freeze([]),
  matchScope: null,
})

function badRequest(message) {
  return new AppError(ERROR_CODES.badRequest, message)
}

function normalizeRules(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw badRequest('rules must be an object')
  }

  const rawKeywords = input.keywords ?? []
  if (!Array.isArray(rawKeywords)) throw badRequest('keywords must be a list')
  if (rawKeywords.some((keyword) => typeof keyword !== 'string')) {
    throw badRequest('every keyword must be a string')
  }

  const keywords = [...new Set(rawKeywords.map((keyword) => keyword.trim()).filter((keyword) => keyword !== ''))]
  if (keywords.length > MAX_KEYWORDS) throw badRequest(`at most ${MAX_KEYWORDS} keywords are allowed`)

  const matchScope = input.matchScope ?? null
  if (matchScope !== null && !MATCH_SCOPES.includes(matchScope)) {
    throw badRequest(`matchScope must be one of ${MATCH_SCOPES.join(', ')} or null`)
  }

  return {
    enabled: input.enabled === true,
    keywords,
    matchScope,
  }
}

export function createPrivacyService({ table } = {}) {
  if (!table) throw new TypeError('table is required')

  function readRules() {
    const stored = table.get(RULES_KEY)
    if (stored === undefined) {
      return { enabled: DEFAULT_RULES.enabled, keywords: [...DEFAULT_RULES.keywords], matchScope: DEFAULT_RULES.matchScope }
    }
    return { enabled: stored.enabled === true, keywords: [...(stored.keywords ?? [])], matchScope: stored.matchScope ?? null }
  }

  async function get() {
    return { rules: readRules() }
  }

  async function put({ rules } = {}) {
    const normalized = normalizeRules(rules)
    await table.put(RULES_KEY, { ...normalized, updatedAt: new Date().toISOString() })
    return { rules: normalized }
  }

  return {
    ops: {
      'privacy.get': get,
      'privacy.put': put,
    },
    get,
    put,
    readRules,
  }
}
