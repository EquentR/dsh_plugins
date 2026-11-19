/**
 * Step-by-step connection diagnosis.
 *
 * The product promise here is honesty, not completeness: each layer reports its
 * own verdict, a failure stops the layers below it, and a rejected login is
 * reported as a rejected login. IMAP cannot tell "the server refuses Basic" from
 * "the password is wrong", so this module never claims it can.
 */

import { AppError, ERROR_CODES } from './errors.js'

export const DIAGNOSE_STEPS = Object.freeze(['dns', 'tcp', 'tls', 'auth', 'fetch'])

const CERTIFICATE_CODES = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'CERT_HAS_EXPIRED',
  'ERR_TLS_CERT_ALTNAME_MISMATCH',
])

const NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EAI_AGAIN',
])

/**
 * Which layer does this failure belong to?
 *
 * @returns {'dns'|'network'|'certificate'|'credentials'|'unknown'}
 */
export function classifyFailure(error = {}) {
  if (error?.authenticationFailed === true) return 'credentials'
  const code = typeof error?.code === 'string' ? error.code : ''
  if (code === 'ENOTFOUND' || code === 'EAI_NONAME') return 'dns'
  if (CERTIFICATE_CODES.has(code)) return 'certificate'
  if (NETWORK_CODES.has(code)) return 'network'
  return 'unknown'
}

function certificateRemedies() {
  return [
    '默认已使用系统证书库；若服务端证书由内部 CA 签发，请确认该 CA 已在 Windows 受信任根中',
    '若为自签名证书，改用「仅信任此证书」，并核对其 SHA-256 指纹',
  ]
}

function passStep(id) {
  return { id, status: 'pass', reason: null, message: null }
}

function failStep(id, reason, message, extra = {}) {
  return { id, status: 'fail', reason, message, ...extra }
}

function skippedStep(id) {
  return { id, status: 'skipped', reason: 'earlier-step-failed', message: null }
}

/**
 * Map a thrown connect/login error onto the step that owns it.
 *
 * `connect` covers dns → tcp → tls, so the classifier decides which of the
 * three the error belongs to. Everything else is already at a known step.
 */
function failureForStep(stepId, error) {
  if (stepId === 'auth') {
    return failStep('auth', 'credentials-rejected', '服务器拒绝了用户名或密码，或拒绝了这个登录方式')
  }
  if (stepId === 'fetch') {
    return failStep('fetch', 'mailbox-unavailable', '认证通过，但无法打开收件箱')
  }
  const layer = classifyFailure(error)
  if (layer === 'dns') {
    return failStep('dns', 'host-unresolved', '无法解析邮件服务器主机名')
  }
  if (layer === 'certificate') {
    return failStep('tls', 'certificate-untrusted', '服务器证书不受信任', { remedies: certificateRemedies() })
  }
  if (layer === 'network') {
    return failStep('tcp', 'network-unreachable', '无法建立到服务器的连接')
  }
  return failStep('tcp', 'unknown', '连接失败，原因未识别')
}

export function createDiagnoseService({ imapFactory, resolvePassword } = {}) {
  if (typeof imapFactory !== 'function') throw new TypeError('imapFactory is required')
  if (typeof resolvePassword !== 'function') throw new TypeError('resolvePassword is required')

  async function diagnose({ account, password } = {}) {
    if (account === null || typeof account !== 'object') {
      throw new AppError(ERROR_CODES.badRequest, 'account is required')
    }

    // Testing a connection happens BEFORE the account is saved, so a typed
    // password has to be usable here. The stored one is the fallback for an
    // account that already exists.
    const typed = typeof password === 'string' && password !== '' ? password : undefined
    const resolved = typed ?? await resolvePassword(account.id)
    if (typeof resolved !== 'string' || resolved === '') {
      throw new AppError(ERROR_CODES.badRequest, 'no password was provided and none is stored for this account')
    }
    const credential = resolved

    const steps = []
    let client
    try {
      client = await imapFactory({ account, password: credential })
    } catch (error) {
      const message = error instanceof AppError ? error.message : '无法创建 IMAP 客户端'
      steps.push(failStep('dns', 'unavailable', message))
      for (const id of DIAGNOSE_STEPS.slice(1)) steps.push(skippedStep(id))
      return { ok: false, steps }
    }

    const stopAfter = (index) => {
      for (const id of DIAGNOSE_STEPS.slice(index + 1)) steps.push(skippedStep(id))
    }

    try {
      await client.connect()
    } catch (error) {
      const failed = failureForStep('connect', error)
      // A dns/tcp/tls failure is reported at its own layer; the layers between
      // the failure and `tcp` still count as passed only when they were actually
      // reached, so report the failure and skip everything below it.
      steps.push(failed)
      const at = DIAGNOSE_STEPS.indexOf(failed.id)
      for (const id of DIAGNOSE_STEPS) {
        if (id === failed.id || steps.some((step) => step.id === id)) continue
        if (DIAGNOSE_STEPS.indexOf(id) < at) steps.push(passStep(id))
        else steps.push(skippedStep(id))
      }
      steps.sort((a, b) => DIAGNOSE_STEPS.indexOf(a.id) - DIAGNOSE_STEPS.indexOf(b.id))
      await settle(client)
      return { ok: false, steps }
    }

    steps.push(passStep('dns'), passStep('tcp'), passStep('tls'))

    try {
      await client.login()
      steps.push(passStep('auth'))
    } catch (error) {
      steps.push(failureForStep('auth', error))
      stopAfter(3)
      await settle(client)
      return { ok: false, steps }
    }

    try {
      await client.select('INBOX')
      steps.push(passStep('fetch'))
    } catch (error) {
      steps.push(failureForStep('fetch', error))
      await settle(client)
      return { ok: false, steps }
    }

    await settle(client)
    return { ok: true, steps }
  }

  async function settle(client) {
    try {
      await client.logout?.()
    } catch {
      // A failing logout does not change the verdict.
    }
    try {
      client.close?.()
    } catch {
      // Same.
    }
  }

  return {
    ops: { 'diagnose.run': diagnose },
  }
}
