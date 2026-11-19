/**
 * Which provider/model an analysis run uses.
 *
 * The plugin follows the user's default selection rather than hard-coding a
 * route, so switching the default model in DSH also switches what reads mail.
 * A configured override exists for people who want a cheaper model for this.
 */

export function resolveModelRoute(ctx, config = {}) {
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
