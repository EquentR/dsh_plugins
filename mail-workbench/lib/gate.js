/**
 * The privacy gate: a pure function from "what we know about this mail" to
 * "what the dialog should pre-tick, and why".
 *
 * Fail-closed is the whole point. There is exactly one way to be pre-ticked —
 * the body was fetched, the rules are live, a scope is chosen, and no active
 * keyword matched. Everything else lands on a non-selected state.
 */

export const GATE_STATE = Object.freeze({
  cleared: 'cleared',
  held: 'held',
  unchecked: 'unchecked',
})

export const GATE_REASON = Object.freeze({
  keyword: 'keyword',
  bodyUnavailable: 'body-unavailable',
  rulesDisabled: 'rules-disabled',
  noKeywords: 'no-keywords',
  noScope: 'no-scope',
  checkFailed: 'check-failed',
})

const SCOPE_SUBJECT = 'subject'
const SCOPE_BODY = 'body'

function normalize(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function scopeIncludes(scope, part) {
  return scope === 'both' || scope === part
}

/** Does `keyword` occur in `text`? An empty keyword never matches. */
export function matchesKeyword(text, keyword) {
  const needle = normalize(keyword)
  if (needle === '') return false
  return normalize(text).includes(needle)
}

function activeKeywords(rules) {
  if (!Array.isArray(rules?.keywords)) return []
  return rules.keywords
    .map((keyword) => normalize(keyword))
    .filter((keyword) => keyword !== '')
}

function held({ hits, fields }) {
  return {
    state: GATE_STATE.held,
    defaultSelected: false,
    reason: GATE_REASON.keyword,
    hits,
    fields,
  }
}

function unchecked(reason, fields) {
  return {
    state: GATE_STATE.unchecked,
    defaultSelected: false,
    reason,
    hits: [],
    fields,
  }
}

/**
 * Evaluate one mail against the current rules.
 *
 * @param {{ mail: { subject?: string, bodyText?: string, bodyAvailable?: boolean },
 *           rules: { enabled?: boolean, keywords?: string[], matchScope?: string|null },
 *           checkFailed?: boolean }} input
 */
export function evaluateGate({ mail, rules, checkFailed = false } = {}) {
  const scope = rules?.matchScope ?? null
  const wantsBody = scope === 'both' || scope === SCOPE_BODY

  const fields = [SCOPE_SUBJECT, 'from']
  if (wantsBody) fields.push('bodyText')

  if (checkFailed) return unchecked(GATE_REASON.checkFailed, fields)
  if (rules?.enabled !== true) return unchecked(GATE_REASON.rulesDisabled, fields)

  const keywords = activeKeywords(rules)
  if (keywords.length === 0) return unchecked(GATE_REASON.noKeywords, fields)
  if (!scopeIncludes(scope, SCOPE_SUBJECT) && !scopeIncludes(scope, SCOPE_BODY)) {
    return unchecked(GATE_REASON.noScope, fields)
  }

  const bodyAvailable = mail?.bodyAvailable !== false
  if (wantsBody && !bodyAvailable) return unchecked(GATE_REASON.bodyUnavailable, fields)

  const haystacks = []
  if (scopeIncludes(scope, SCOPE_SUBJECT)) haystacks.push(mail?.subject ?? '')
  if (scopeIncludes(scope, SCOPE_BODY)) haystacks.push(bodyAvailable ? mail?.bodyText ?? '' : '')

  const hits = keywords.filter((keyword) => haystacks.some((text) => matchesKeyword(text, keyword)))
  if (hits.length > 0) return held({ hits: [...new Set(hits)], fields })

  return {
    state: GATE_STATE.cleared,
    defaultSelected: true,
    reason: null,
    hits: [],
    fields,
  }
}
