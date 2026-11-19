/**
 * Read-side mail operations: the list the Client pages through, and the detail
 * the reader renders.
 *
 * The body is fetched on demand and never stored. That is why a detail response
 * distinguishes "the body was not available" from "the body was empty": the
 * first is a state the reader must show.
 */

import { AppError, ERROR_CODES } from './errors.js'
import { sanitizeMailHtml, toPlainText, contentSecurityPolicy, rewriteCidSources, extractLinks } from './render.js'

export const ASSET_PATH = '/api/mail-workbench.asset'

function parseUid(uid) {
  const parsed = Number(uid)
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new AppError(ERROR_CODES.badRequest, 'uid must be a positive integer')
  }
  return parsed
}

export function createMailService({ store, accounts, readBody, todos } = {}) {
  if (!store) throw new TypeError('store is required')
  if (typeof accounts !== 'function') throw new TypeError('accounts is required')
  if (typeof readBody !== 'function') throw new TypeError('readBody is required')

  function accountOf(accountId) {
    const found = accounts().find((candidate) => candidate.id === accountId)
    if (found === undefined) throw new AppError(ERROR_CODES.notFound, 'no such account')
    return found
  }

  async function list(input = {}) {
    const { accountId, folder, search, unreadOnly, hasAttachments, importance, limit, offset } = input
    accountOf(accountId)

    return store.listMails({
      accountId,
      folder,
      search,
      unreadOnly: unreadOnly === true,
      hasAttachments: hasAttachments === true,
      importance,
      limit,
      offset,
    })
  }

  async function get(input = {}) {
    const { accountId, folder, uid, uidValidity } = input
    accountOf(accountId)

    const mail = store.getMail({ accountId, folder, uid: parseUid(uid), uidValidity })
    if (mail === undefined) throw new AppError(ERROR_CODES.notFound, 'no such mail')

    const body = await readBody({ account: accounts().find((candidate) => candidate.id === accountId), folder, uid: mail.uid })

    const html = rewriteCidSources(sanitizeMailHtml(body?.html), body?.inlineImages)
    const text = typeof body?.text === 'string' && body.text.trim() !== '' ? body.text : toPlainText(body?.html)

    return {
      accountId,
      folder,
      uid: mail.uid,
      uidValidity: mail.uidValidity,
      headers: {
        from: { name: mail.fromName, address: mail.fromAddress },
        to: mail.to,
        cc: mail.cc,
        subject: mail.subject,
        date: mail.date,
        messageId: mail.messageId,
        inReplyTo: mail.inReplyTo,
        references: mail.references,
      },
      bodyAvailable: body !== undefined && body !== null,
      html,
      text,
      // The frame cannot report a click back, so the external targets are
      // surfaced here for the reader to open deliberately.
      links: extractLinks(html),
      csp: contentSecurityPolicy(),
      attachments: Array.isArray(body?.attachments)
        ? body.attachments.map((attachment) => ({
          filename: attachment.filename,
          size: attachment.size,
          contentType: attachment.contentType,
        }))
        : [],
      flags: mail.flags,
      seen: mail.seen,
      importance: mail.importance,
    }
  }

  async function badge({ accountId } = {}) {
    accountOf(accountId)
    const unread = store.countUnread(accountId)
    const openTodos = typeof todos?.countOpen === 'function' ? todos.countOpen() : 0
    const overdueTodos = typeof todos?.countOverdue === 'function' ? todos.countOverdue() : 0
    return { unread, openTodos, overdueTodos, total: unread + openTodos }
  }

  return {
    ops: {
      'mails.list': list,
      'mails.get': get,
      'badge.get': badge,
    },
  }
}
