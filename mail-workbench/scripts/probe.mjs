#!/usr/bin/env node
/**
 * P-1 连通性探测（规格里的门禁）。
 *
 * 在写任何界面代码之前，先对一台**真实**服务器回答一个问题：这套方案到底
 * 能不能连上。它回答四件事，四件事都决定后面的实现走向：
 *
 *   1. IMAP 能否用 Basic over TLS 登录（否则整个内网 Exchange 方案不成立）；
 *   2. 服务器是否宣告 CONDSTORE / QRESYNC（决定已读同步走哪条分支）；
 *   3. 证书是否被系统 CA 验证通过（决定是否需要「仅信任此证书」）；
 *   4. 认证机制列表里到底有什么（CAPABILITY 里的 AUTH=）。
 *
 * 报告不含密码、不含邮件主题与正文。退出码：0 全通过；1 有必检项失败；2 参数错误。
 *
 * 协议细节收在 `openSession` 之后：默认实现对真实 socket 说话，测试注入一个假的
 * session 即可验证每一步的判定与短路，不需要模拟 TCP。
 *
 * 用法：
 *   node scripts/probe.mjs --host mail.corp.example --port 993 --user 'CORP\me' --pass-env MAIL_PASS
 */

import tls from 'node:tls'
import { createHash } from 'node:crypto'

export const EXIT = Object.freeze({ ok: 0, failed: 1, usage: 2 })

export const STEPS = Object.freeze(['dns', 'tcp', 'tls', 'capability', 'login', 'select', 'fetch', 'smtp'])

function usageError(message) {
  return Object.assign(new Error(message), { usage: true })
}

/** Minimal `--key value` parser: no surprises, no dependencies. */
export function parseArgs(argv = []) {
  const options = {
    host: '', port: 993, user: '', passEnv: 'MAIL_PROBE_PASSWORD',
    smtpHost: null, smtpPort: 587, insecure: false, timeoutMs: 15000,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (!arg.startsWith('--')) throw usageError(`unexpected argument: ${arg}`)
    const key = arg.slice(2)

    if (key === 'insecure') { options.insecure = true; continue }

    const value = argv[index + 1]
    if (value === undefined || value.startsWith('--')) throw usageError(`--${key} needs a value`)
    index += 1

    if (key === 'host') options.host = value
    else if (key === 'port') options.port = Number(value)
    else if (key === 'user') options.user = value
    else if (key === 'pass-env') options.passEnv = value
    else if (key === 'smtp-host') options.smtpHost = value
    else if (key === 'smtp-port') options.smtpPort = Number(value)
    else if (key === 'timeout-ms') options.timeoutMs = Number(value)
    else throw usageError(`unknown option: --${key}`)
  }

  if (options.host === '') throw usageError('--host is required')
  if (options.user === '') throw usageError('--user is required')
  if (!Number.isInteger(options.port) || options.port < 1 || options.port > 65535) {
    throw usageError('--port must be a port')
  }
  if (!Number.isInteger(options.smtpPort) || options.smtpPort < 1 || options.smtpPort > 65535) {
    throw usageError('--smtp-port must be a port')
  }
  options.smtpHost ??= options.host
  return options
}

const CERTIFICATE_CODES = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_TLS_CERT_ALTNAME_INVALID',
  'CERT_HAS_EXPIRED',
])

export function classify(error = {}) {
  if (error?.authenticationFailed === true) return 'credentials'
  const code = typeof error?.code === 'string' ? error.code : ''
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'dns'
  if (CERTIFICATE_CODES.has(code)) return 'certificate'
  if (code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'ETIMEDOUT' || code === 'EHOSTUNREACH') return 'network'
  return 'unknown'
}

/** `* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN CONDSTORE] ...` → tags */
export function parseCapabilities(greeting) {
  const match = /\[CAPABILITY ([^\]]+)\]/iu.exec(String(greeting))
  if (match === null) return []
  return match[1].trim().split(/\s+/u).filter((token) => token !== '')
}

export function summarize(capabilities = []) {
  const upper = capabilities.map((token) => String(token).toUpperCase())
  return {
    authMechanisms: upper.filter((token) => token.startsWith('AUTH=')),
    condstore: upper.includes('CONDSTORE'),
    qresync: upper.includes('QRESYNC'),
    starttls: upper.includes('STARTTLS'),
    idle: upper.includes('IDLE'),
  }
}

/** SHA-256 over a certificate's DER bytes, hex — shown so a human can compare it. */
export function certificateFingerprint(pem) {
  if (typeof pem !== 'string' || pem === '') return null
  const body = pem
    .replace(/-----BEGIN CERTIFICATE-----/gu, '')
    .replace(/-----END CERTIFICATE-----/gu, '')
    .replace(/\s+/gu, '')
  return createHash('sha256').update(Buffer.from(body, 'base64')).digest('hex')
}

function step(id, status, extra = {}) {
  return { id, status, ...extra }
}

function skippedFrom(index) {
  return STEPS.slice(index + 1).map((id) => step(id, 'skipped'))
}

function messageFor(kind) {
  if (kind === 'dns') return '无法解析服务器主机名'
  if (kind === 'certificate') return '服务器证书不受信任：改用系统证书库，或使用「仅信任此证书」'
  if (kind === 'credentials') return '服务器拒绝了用户名或密码，或拒绝了这个登录方式'
  return '无法建立到服务器的连接'
}

/**
 * Run the probe.
 *
 * `openSession` resolves to an IMAP session: `{ capabilities, peerCertificate,
 * login, select, fetchOne, close }`. `probeSmtp` resolves to a reachability
 * verdict. Both are injected so the decision table is testable without a server.
 */
export async function probe({ options, openSession, probeSmtp } = {}) {
  const steps = []
  let session

  try {
    session = await openSession(options)
    steps.push(step('dns', 'pass'), step('tcp', 'pass'), step('tls', 'pass'))
  } catch (error) {
    const kind = classify(error)
    const failed = kind === 'dns' ? 'dns' : kind === 'certificate' ? 'tls' : 'tcp'
    const at = STEPS.indexOf(failed)
    for (const id of STEPS) {
      if (id === failed) steps.push(step(id, 'fail', { reason: kind, message: messageFor(kind) }))
      else steps.push(step(id, STEPS.indexOf(id) > at ? 'skipped' : 'pass'))
    }
    return { ok: false, steps, capabilities: null, certificate: null }
  }

  const certificate = {
    fingerprint: certificateFingerprint(session.peerCertificate),
    systemVerified: session.systemVerified !== false,
  }

  if (!Array.isArray(session.capabilities) || session.capabilities.length === 0) {
    steps.push(step('capability', 'fail', { reason: 'unknown', message: '服务器未宣告 CAPABILITY' }))
    steps.push(...skippedFrom(3))
    return { ok: false, steps, capabilities: null, certificate }
  }
  const capabilities = session.capabilities
  steps.push(step('capability', 'pass', { capabilities }))

  try {
    await session.login(options.user, options.password)
    steps.push(step('login', 'pass'))
  } catch (error) {
    // 本地部署的 Exchange IMAP 没有现代认证退路，但协议层无法区分
    // 「密码错」与「认证策略拦了 Basic」——所以这里只陈述事实。
    steps.push(step('login', 'fail', { reason: 'credentials', message: messageFor('credentials') }))
    steps.push(...skippedFrom(4))
    return { ok: false, steps, capabilities, certificate }
  }

  try {
    await session.select('INBOX')
    steps.push(step('select', 'pass'))
  } catch (error) {
    steps.push(step('select', 'fail', { reason: classify(error), message: '登录成功，但无法打开收件箱' }))
    steps.push(...skippedFrom(5))
    return { ok: false, steps, capabilities, certificate }
  }

  try {
    await session.fetchOne()
    steps.push(step('fetch', 'pass'))
  } catch (error) {
    steps.push(step('fetch', 'fail', { reason: classify(error), message: '收件箱可打开，但取不到任何邮件' }))
    steps.push(...skippedFrom(6))
    return { ok: false, steps, capabilities, certificate }
  }

  try {
    // P0 不发送，所以 SMTP 只验可达与 STARTTLS 能力。
    await probeSmtp(options)
    steps.push(step('smtp', 'pass'))
  } catch (error) {
    steps.push(step('smtp', 'fail', { reason: classify(error), message: 'SMTP 不可达或未提供 STARTTLS' }))
    return { ok: false, steps, capabilities, certificate }
  }

  await session.close?.()
  return { ok: true, steps, capabilities, certificate }
}

// ---------------------------------------------------------------------------
// Real transport: one TLS socket, IMAP verbs, and an SMTP EHLO.
// ---------------------------------------------------------------------------

function readLine(socket) {
  return new Promise((resolve, reject) => {
    let buffer = ''
    const cleanup = () => {
      socket.removeListener('data', onData)
      socket.removeListener('error', onError)
    }
    const onData = (chunk) => {
      buffer += chunk.toString('utf8')
      const newline = buffer.indexOf('\r\n')
      if (newline === -1) return
      cleanup()
      resolve(buffer.slice(0, newline))
    }
    const onError = (error) => {
      cleanup()
      reject(error)
    }
    socket.on('data', onData)
    socket.on('error', onError)
  })
}

function connectTls(options) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({
      host: options.host,
      port: options.port,
      servername: options.host,
      rejectUnauthorized: options.insecure !== true,
    })
    socket.setTimeout(options.timeoutMs, () => {
      socket.destroy(Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' }))
    })
    socket.once('secureConnect', () => resolve(socket))
    socket.once('error', reject)
  })
}

function quote(value) {
  return `"${String(value).replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
}

async function socketSession(options) {
  const socket = await connectTls(options)
  const peer = socket.getPeerCertificate?.() ?? {}
  const systemVerified = socket.authorized === true

  return {
    peerCertificate: peer.raw === undefined ? null : peer.raw.toString('base64'),
    systemVerified,
    capabilities: await (async () => {
      const greeting = await readLine(socket)
      const advertised = parseCapabilities(greeting)
      if (advertised.length > 0) return advertised
      socket.write('a1 CAPABILITY\r\n')
      for (;;) {
        const line = await readLine(socket)
        const fromLine = parseCapabilities(line)
        if (fromLine.length > 0) return fromLine
        if (/^a1 (NO|BAD)/iu.test(line)) throw Object.assign(new Error('CAPABILITY refused'), { code: 'CAPABILITY_REFUSED' })
        if (/^a1 OK/iu.test(line)) return []
      }
    })(),
    async login(user, pass) {
      socket.write(`a2 LOGIN ${quote(user)} ${quote(pass)}\r\n`)
      const line = await readLine(socket)
      if (/^a2 OK/iu.test(line)) return true
      throw Object.assign(new Error('login rejected'), { authenticationFailed: true })
    },
    async select(path) {
      socket.write(`a3 SELECT ${quote(path)}\r\n`)
      for (;;) {
        const line = await readLine(socket)
        if (/^a3 OK/iu.test(line)) return true
        if (/^a3 (NO|BAD)/iu.test(line)) throw Object.assign(new Error('select failed'), { code: 'SELECT_FAILED' })
      }
    },
    /** Read-only: UID only, never BODY[], so nothing is marked \Seen. */
    async fetchOne() {
      socket.write('a4 FETCH 1:* (UID)\r\n')
      let sawUid = false
      for (;;) {
        const line = await readLine(socket)
        if (/^a4 OK/iu.test(line)) {
          if (!sawUid) throw Object.assign(new Error('no uid in the response'), { code: 'FETCH_EMPTY' })
          return true
        }
        if (/^a4 (NO|BAD)/iu.test(line)) throw Object.assign(new Error('fetch failed'), { code: 'FETCH_FAILED' })
        if (/\bUID\b/iu.test(line)) sawUid = true
      }
    },
    async close() {
      try {
        socket.write('a9 LOGOUT\r\n')
      } catch {
        // ignore
      }
      socket.destroy?.()
    },
  }
}

async function socketSmtpProbe(options) {
  const socket = await new Promise((resolve, reject) => {
    const plain = tls.connect({
      host: options.smtpHost,
      port: options.smtpPort,
      servername: options.smtpHost,
      rejectUnauthorized: options.insecure !== true,
    })
    plain.setTimeout(options.timeoutMs, () => plain.destroy(Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' })))
    plain.once('error', reject)
    plain.once('connect', () => resolve(plain))
  })

  try {
    const banner = await readLine(socket)
    if (!/^220/u.test(banner)) throw Object.assign(new Error('unexpected banner'), { code: 'SMTP_BANNER' })

    socket.write('EHLO mail-workbench-probe\r\n')
    const capabilities = []
    for (;;) {
      const line = await readLine(socket)
      if (/^250 /u.test(line)) break
      if (/^250-/u.test(line)) capabilities.push(line.slice(4).trim().toUpperCase())
      if (/^5\d\d/u.test(line)) throw Object.assign(new Error('EHLO refused'), { code: 'SMTP_EHLO' })
    }
    if (!capabilities.some((entry) => entry.startsWith('STARTTLS'))) {
      throw Object.assign(new Error('STARTTLS not offered'), { code: 'SMTP_NO_STARTTLS' })
    }
    return true
  } finally {
    try {
      socket.write('QUIT\r\n')
    } catch {
      // ignore
    }
    socket.destroy?.()
  }
}

function renderSummary(report) {
  const lines = ['', '探测结果：']
  for (const entry of report.steps) {
    const mark = entry.status === 'pass' ? 'PASS' : entry.status === 'fail' ? 'FAIL' : '----'
    lines.push(`  [${mark}] ${entry.id}${entry.message === undefined ? '' : ` — ${entry.message}`}`)
  }
  if (report.certificate?.fingerprint !== null && report.certificate?.fingerprint !== undefined) {
    lines.push('', `证书 SHA-256: ${report.certificate.fingerprint}`)
    lines.push(`系统 CA 校验: ${report.certificate.systemVerified ? '通过' : '未通过（考虑「仅信任此证书」）'}`)
  }
  if (report.capabilities !== null) {
    const summary = summarize(report.capabilities)
    lines.push('', '服务器能力：', `  认证机制: ${summary.authMechanisms.join(', ') || '(未宣告)'}`)
    lines.push(`  CONDSTORE: ${summary.condstore ? '有（已读同步可走增量）' : '无（需周期对账）'}`)
    lines.push(`  QRESYNC: ${summary.qresync ? '有' : '无'}  STARTTLS: ${summary.starttls ? '有' : '无'}  IDLE: ${summary.idle ? '有' : '无'}`)
  }
  lines.push('', report.ok ? '结论：通道可用，可以进入实现。' : '结论：存在必检项失败，先解决再进入实现。')
  return lines.join('\n')
}

async function main() {
  let options
  try {
    options = parseArgs(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`${error.message}\n`)
    process.exit(EXIT.usage)
  }

  const password = process.env[options.passEnv]
  if (typeof password !== 'string' || password === '') {
    process.stderr.write(`环境变量 ${options.passEnv} 里没有密码。用 --pass-env 指定变量名。\n`)
    process.exit(EXIT.usage)
  }

  const report = await probe({
    options: { ...options, password },
    openSession: socketSession,
    probeSmtp: socketSmtpProbe,
  })

  process.stdout.write(`${JSON.stringify({
    host: options.host,
    port: options.port,
    smtpHost: options.smtpHost,
    smtpPort: options.smtpPort,
    ok: report.ok,
    certificate: report.certificate,
    steps: report.steps,
    capabilities: report.capabilities === null ? null : summarize(report.capabilities),
  }, null, 2)}\n`)
  process.stderr.write(`${renderSummary(report)}\n`)
  process.exit(report.ok ? EXIT.ok : EXIT.failed)
}

const invokedDirectly = process.argv[1] !== undefined
  && process.argv[1].replaceAll('\\', '/').endsWith('scripts/probe.mjs')

if (invokedDirectly) await main()
