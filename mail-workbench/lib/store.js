/**
 * The local mail index.
 *
 * Mail volume is the reason this is SQLite and not the KV store: paging,
 * filtering, unread counts and Chinese substring search all need an index, and
 * the KV backend rewrites a whole unit file per write.
 *
 * Identity is `(accountId, folder, uidValidity, uid)`. `messageId` is indexed
 * for threading only — the same Message-ID legitimately exists in two folders.
 */

import { DatabaseSync } from 'node:sqlite'

const SCHEMA_VERSION = 1

const SCHEMA = `
CREATE TABLE IF NOT EXISTS folders (
  account_id        TEXT NOT NULL,
  path              TEXT NOT NULL,
  name              TEXT NOT NULL,
  special_use       TEXT,
  uid_validity      INTEGER NOT NULL,
  highest_synced_uid INTEGER NOT NULL DEFAULT 0,
  highest_modseq    INTEGER,
  last_sync_at      TEXT,
  PRIMARY KEY (account_id, path)
);

CREATE TABLE IF NOT EXISTS mails (
  account_id      TEXT NOT NULL,
  folder          TEXT NOT NULL,
  uid             INTEGER NOT NULL,
  uid_validity    INTEGER NOT NULL,
  message_id      TEXT,
  thread_id       TEXT,
  in_reply_to     TEXT,
  references_hdr  TEXT,
  subject         TEXT NOT NULL DEFAULT '',
  from_name       TEXT,
  from_address    TEXT NOT NULL DEFAULT '',
  to_json         TEXT NOT NULL DEFAULT '[]',
  cc_json         TEXT NOT NULL DEFAULT '[]',
  date            TEXT NOT NULL,
  flags           TEXT NOT NULL DEFAULT '[]',
  importance      TEXT NOT NULL DEFAULT 'normal',
  has_html        INTEGER NOT NULL DEFAULT 0,
  has_attachments INTEGER NOT NULL DEFAULT 0,
  snippet         TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (account_id, folder, uid_validity, uid)
);

CREATE INDEX IF NOT EXISTS mails_by_date ON mails (account_id, date DESC);
CREATE INDEX IF NOT EXISTS mails_by_message_id ON mails (account_id, message_id);
CREATE INDEX IF NOT EXISTS mails_by_thread ON mails (account_id, thread_id);

CREATE VIRTUAL TABLE IF NOT EXISTS mails_fts USING fts5 (
  subject,
  from_address,
  snippet,
  tokenize = 'trigram'
);

CREATE TABLE IF NOT EXISTS analyses (
  account_id  TEXT NOT NULL,
  folder      TEXT NOT NULL,
  uid         INTEGER NOT NULL,
  status      TEXT NOT NULL,
  model       TEXT,
  route       TEXT,
  summary     TEXT,
  reply_hint  TEXT,
  todos_json  TEXT NOT NULL DEFAULT '[]',
  questions_json TEXT NOT NULL DEFAULT '[]',
  sent_fields TEXT NOT NULL DEFAULT '[]',
  truncated   INTEGER NOT NULL DEFAULT 0,
  analyzed_at TEXT NOT NULL,
  PRIMARY KEY (account_id, folder, uid)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  at          TEXT NOT NULL,
  account_id  TEXT NOT NULL,
  folder      TEXT NOT NULL,
  uid         INTEGER NOT NULL,
  action      TEXT NOT NULL,
  fields_json TEXT NOT NULL DEFAULT '[]',
  model       TEXT,
  route       TEXT,
  note        TEXT
);
`

function toJson(value) {
  return JSON.stringify(Array.isArray(value) ? value : [])
}

function parseJson(value, fallback) {
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : fallback
  } catch {
    return fallback
  }
}

function isSeen(flags) {
  return flags.includes('\\Seen')
}

/**
 * Bring an existing database up to the current shape.
 *
 * `CREATE TABLE IF NOT EXISTS` never adds a column to a table that already
 * exists, so a column added after the first release needs an explicit ALTER.
 */
function migrate(db) {
  const columns = db.prepare('PRAGMA table_info(audit_log)').all().map((column) => column.name)
  if (!columns.includes('note')) {
    db.exec('ALTER TABLE audit_log ADD COLUMN note TEXT')
  }
}

function importanceOf(row) {
  return row.importance ?? 'normal'
}

/** A search term that cannot be mistaken for FTS5 syntax. */
function toFtsQuery(term) {
  const cleaned = String(term).replace(/["*^:()-]/gu, ' ').trim()
  if (cleaned === '') return null
  // trigram tokenizer wants plain text; quoting keeps punctuation from acting
  // as a query operator.
  return `"${cleaned}"`
}

export function createIndexStore({ path = ':memory:' } = {}) {
  const db = new DatabaseSync(path)

  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(SCHEMA)
  migrate(db)
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`)

  const upsertMail = db.prepare(`
    INSERT INTO mails (
      account_id, folder, uid, uid_validity, message_id, thread_id, in_reply_to,
      references_hdr, subject, from_name, from_address, to_json, cc_json, date,
      flags, importance, has_html, has_attachments, snippet
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (account_id, folder, uid_validity, uid) DO UPDATE SET
      message_id = excluded.message_id,
      thread_id = excluded.thread_id,
      in_reply_to = excluded.in_reply_to,
      references_hdr = excluded.references_hdr,
      subject = excluded.subject,
      from_name = excluded.from_name,
      from_address = excluded.from_address,
      to_json = excluded.to_json,
      cc_json = excluded.cc_json,
      date = excluded.date,
      flags = excluded.flags,
      importance = excluded.importance,
      has_html = excluded.has_html,
      has_attachments = excluded.has_attachments,
      snippet = excluded.snippet
  `)

  const deleteFtsFor = db.prepare('DELETE FROM mails_fts WHERE rowid = ?')
  const insertFts = db.prepare('INSERT INTO mails_fts (rowid, subject, from_address, snippet) VALUES (?, ?, ?, ?)')

  function rowIdOf(accountId, folder, uidValidity, uid) {
    const row = db.prepare(
      'SELECT rowid AS rid FROM mails WHERE account_id = ? AND folder = ? AND uid_validity = ? AND uid = ?',
    ).get(accountId, folder, uidValidity, uid)
    return row?.rid
  }

  function presentRow(row) {
    const flags = parseJson(row.flags, [])
    return {
      accountId: row.account_id,
      folder: row.folder,
      uid: row.uid,
      uidValidity: row.uid_validity,
      messageId: row.message_id,
      threadId: row.thread_id,
      inReplyTo: row.in_reply_to,
      references: row.references_hdr,
      subject: row.subject,
      fromName: row.from_name,
      fromAddress: row.from_address,
      to: parseJson(row.to_json, []),
      cc: parseJson(row.cc_json, []),
      date: row.date,
      flags,
      seen: isSeen(flags),
      importance: importanceOf(row),
      hasHtml: row.has_html === 1,
      hasAttachments: row.has_attachments === 1,
      snippet: row.snippet,
    }
  }

  function upsertMails(accountId, folder, mails, { uidValidity = 1 } = {}) {
    if (!Array.isArray(mails) || mails.length === 0) return 0

    db.exec('BEGIN')
    try {
      for (const mail of mails) {
        const uid = Number(mail.uid)
        const flags = Array.isArray(mail.flags) ? mail.flags : []
        const from = mail.from ?? {}

        upsertMail.run(
          accountId,
          folder,
          uid,
          uidValidity,
          mail.messageId ?? null,
          mail.threadId ?? mail.messageId ?? null,
          mail.inReplyTo ?? null,
          mail.references ?? null,
          mail.subject ?? '',
          from.name ?? null,
          from.address ?? '',
          toJson(mail.to),
          toJson(mail.cc),
          mail.date ?? new Date(0).toISOString(),
          JSON.stringify(flags),
          mail.importance ?? 'normal',
          mail.hasHtml === true ? 1 : 0,
          mail.hasAttachments === true ? 1 : 0,
          mail.snippet ?? '',
        )

        const rid = rowIdOf(accountId, folder, uidValidity, uid)
        if (rid !== undefined) {
          deleteFtsFor.run(rid)
          insertFts.run(rid, mail.subject ?? '', from.address ?? '', mail.snippet ?? '')
        }
      }
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }

    return mails.length
  }

  function buildWhere({ accountId, folder, search, unreadOnly, hasAttachments, importance }) {
    const clauses = ['m.account_id = ?']
    const params = [accountId]

    if (folder !== undefined) {
      clauses.push('m.folder = ?')
      params.push(folder)
    }
    if (unreadOnly === true) {
      clauses.push("m.flags NOT LIKE '%\\\\Seen%'")
    }
    if (hasAttachments === true) {
      clauses.push('m.has_attachments = 1')
    }
    if (importance !== undefined) {
      clauses.push('m.importance = ?')
      params.push(importance)
    }

    const fts = typeof search === 'string' ? toFtsQuery(search) : null
    if (fts !== null) {
      clauses.push('m.rowid IN (SELECT rowid FROM mails_fts WHERE mails_fts MATCH ?)')
      params.push(fts)
    }

    return { where: clauses.join(' AND '), params }
  }

  function listMails(query = {}) {
    const { accountId, limit = 50, offset = 0 } = query
    const { where, params } = buildWhere(query)

    const total = db.prepare(`SELECT COUNT(*) AS count FROM mails m WHERE ${where}`).get(...params).count

    const rows = db.prepare(
      `SELECT m.* FROM mails m WHERE ${where} ORDER BY m.date DESC, m.uid DESC LIMIT ? OFFSET ?`,
    ).all(...params, Math.max(1, Math.min(500, Number(limit) || 50)), Math.max(0, Number(offset) || 0))

    return { total, mails: rows.map(presentRow), limit, offset }
  }

  function getMail({ accountId, folder, uid, uidValidity }) {
    const row = uidValidity === undefined
      ? db.prepare('SELECT * FROM mails WHERE account_id = ? AND folder = ? AND uid = ?').get(accountId, folder, uid)
      : db.prepare('SELECT * FROM mails WHERE account_id = ? AND folder = ? AND uid_validity = ? AND uid = ?').get(accountId, folder, uidValidity, uid)
    return row === undefined ? undefined : presentRow(row)
  }

  function setFlags(accountId, folder, uid, flags) {
    const row = db.prepare('SELECT uid_validity FROM mails WHERE account_id = ? AND folder = ? AND uid = ?').get(accountId, folder, uid)
    if (row === undefined) return false
    db.prepare('UPDATE mails SET flags = ? WHERE account_id = ? AND folder = ? AND uid_validity = ? AND uid = ?')
      .run(JSON.stringify(Array.isArray(flags) ? flags : []), accountId, folder, row.uid_validity, uid)
    return true
  }

  function deleteMails(accountId, folder, uids) {
    const list = Array.isArray(uids) ? uids : []
    if (list.length === 0) return 0

    const rips = []
    const find = db.prepare('SELECT rowid AS rid FROM mails WHERE account_id = ? AND folder = ? AND uid = ?')
    for (const uid of list) {
      const row = find.get(accountId, folder, uid)
      if (row !== undefined) rips.push(row.rid)
    }

    const del = db.prepare('DELETE FROM mails WHERE account_id = ? AND folder = ? AND uid = ?')
    for (const uid of list) del.run(accountId, folder, uid)
    for (const rid of rips) deleteFtsFor.run(rid)

    return rips.length
  }

  function listUids(accountId, folder) {
    return db.prepare('SELECT uid FROM mails WHERE account_id = ? AND folder = ? ORDER BY uid ASC')
      .all(accountId, folder)
      .map((row) => row.uid)
  }

  function resetFolder(accountId, folder, uidValidity) {
    const rips = db.prepare('SELECT rowid AS rid FROM mails WHERE account_id = ? AND folder = ?').all(accountId, folder)
    db.prepare('DELETE FROM mails WHERE account_id = ? AND folder = ?').run(accountId, folder)
    for (const row of rips) deleteFtsFor.run(row.rid)
    db.prepare('INSERT INTO folders (account_id, path, name, uid_validity, highest_synced_uid) VALUES (?, ?, ?, ?, 0) ON CONFLICT (account_id, path) DO UPDATE SET uid_validity = excluded.uid_validity, highest_synced_uid = 0, highest_modseq = NULL')
      .run(accountId, folder, folder, uidValidity)
  }

  function upsertFolder(accountId, folder) {
    db.prepare(`
      INSERT INTO folders (account_id, path, name, special_use, uid_validity, highest_synced_uid, highest_modseq, last_sync_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (account_id, path) DO UPDATE SET
        name = excluded.name,
        special_use = excluded.special_use,
        uid_validity = excluded.uid_validity,
        highest_synced_uid = excluded.highest_synced_uid,
        highest_modseq = excluded.highest_modseq,
        last_sync_at = excluded.last_sync_at
    `).run(
      accountId,
      folder.path,
      folder.name ?? folder.path,
      folder.specialUse ?? null,
      Number(folder.uidValidity ?? 1),
      Number(folder.highestSyncedUid ?? 0),
      folder.highestModseq === undefined || folder.highestModseq === null ? null : Number(folder.highestModseq),
      folder.lastSyncAt ?? null,
    )
  }

  function getFolder(accountId, path) {
    const row = db.prepare('SELECT * FROM folders WHERE account_id = ? AND path = ?').get(accountId, path)
    if (row === undefined) return undefined
    return {
      accountId: row.account_id,
      path: row.path,
      name: row.name,
      specialUse: row.special_use,
      uidValidity: row.uid_validity,
      highestSyncedUid: row.highest_synced_uid,
      highestModseq: row.highest_modseq,
      lastSyncAt: row.last_sync_at,
    }
  }

  function listFolders(accountId) {
    return db.prepare('SELECT * FROM folders WHERE account_id = ? ORDER BY path ASC').all(accountId).map((row) => getFolder(accountId, row.path))
  }

  function countUnread(accountId) {
    return db.prepare("SELECT COUNT(*) AS count FROM mails WHERE account_id = ? AND flags NOT LIKE '%\\\\Seen%'").get(accountId).count
  }

  function deleteAccount(accountId) {
    const rips = db.prepare('SELECT rowid AS rid FROM mails WHERE account_id = ?').all(accountId)
    db.prepare('DELETE FROM mails WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM folders WHERE account_id = ?').run(accountId)
    for (const row of rips) deleteFtsFor.run(row.rid)
  }

  function lastSyncAt(accountId) {
    const row = db.prepare('SELECT MAX(last_sync_at) AS at FROM folders WHERE account_id = ?').get(accountId)
    return row?.at ?? null
  }

  function putAnalysis({ accountId, folder, uid, analysis }) {
    db.prepare(`
      INSERT INTO analyses (account_id, folder, uid, status, model, route, summary, reply_hint,
        todos_json, questions_json, sent_fields, truncated, analyzed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (account_id, folder, uid) DO UPDATE SET
        status = excluded.status,
        model = excluded.model,
        route = excluded.route,
        summary = excluded.summary,
        reply_hint = excluded.reply_hint,
        todos_json = excluded.todos_json,
        questions_json = excluded.questions_json,
        sent_fields = excluded.sent_fields,
        truncated = excluded.truncated,
        analyzed_at = excluded.analyzed_at
    `).run(
      accountId,
      folder,
      uid,
      analysis.status,
      analysis.model ?? null,
      analysis.route ?? null,
      analysis.summary ?? null,
      analysis.replyHint ?? null,
      JSON.stringify(analysis.todos ?? []),
      JSON.stringify(analysis.questions ?? []),
      JSON.stringify(analysis.sentFields ?? []),
      analysis.truncated === true ? 1 : 0,
      analysis.analyzedAt ?? new Date().toISOString(),
    )
  }

  function getAnalysis({ accountId, folder, uid }) {
    const row = db.prepare('SELECT * FROM analyses WHERE account_id = ? AND folder = ? AND uid = ?').get(accountId, folder, uid)
    if (row === undefined) return undefined
    return {
      status: row.status,
      model: row.model,
      route: row.route,
      summary: row.summary,
      replyHint: row.reply_hint,
      todos: parseJson(row.todos_json, []),
      questions: parseJson(row.questions_json, []),
      sentFields: parseJson(row.sent_fields, []),
      truncated: row.truncated === 1,
      analyzedAt: row.analyzed_at,
    }
  }

  function appendAudit(entry) {
    db.prepare(`
      INSERT INTO audit_log (at, account_id, folder, uid, action, fields_json, model, route, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      entry.at ?? new Date().toISOString(),
      entry.accountId,
      entry.folder,
      Number(entry.uid),
      entry.action,
      JSON.stringify(entry.fields ?? []),
      entry.model ?? null,
      entry.route ?? null,
      typeof entry.note === 'string' ? entry.note.slice(0, 500) : null,
    )
  }

  function listAudit({ accountId, limit = 100 } = {}) {
    const rows = db.prepare('SELECT * FROM audit_log WHERE account_id = ? ORDER BY id DESC LIMIT ?')
      .all(accountId, Math.max(1, Math.min(500, Number(limit) || 100)))
    return rows.map((row) => ({
      at: row.at,
      accountId: row.account_id,
      folder: row.folder,
      uid: row.uid,
      action: row.action,
      fields: parseJson(row.fields_json, []),
      model: row.model,
      route: row.route,
    }))
  }

  return {
    upsertMails,
    listMails,
    getMail,
    setFlags,
    deleteMails,
    listUids,
    resetFolder,
    upsertFolder,
    getFolder,
    listFolders,
    countUnread,
    deleteAccount,
    lastSyncAt,
    putAnalysis,
    getAnalysis,
    appendAudit,
    listAudit,
    close: () => db.close(),
  }
}
