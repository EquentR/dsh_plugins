/**
 * A scripted `llm` service double.
 *
 * The real service streams `StreamChunk`s; this one yields the same chunk shape
 * so the product's stream assembly is exercised for real, and records every
 * request so tests can assert on what was actually sent.
 */

export function fakeLlm({ response = '{}', error = null, chunks = null } = {}) {
  const calls = []

  async function* stream(options) {
    calls.push(options)
    if (error !== null) throw error
    if (Array.isArray(chunks)) {
      for (const chunk of chunks) yield chunk
      return
    }

    const text = typeof response === 'function' ? response(options) : response
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text }
    yield { type: 'block-end', index: 0, block: { type: 'text', text } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }

  return { calls, stream }
}
