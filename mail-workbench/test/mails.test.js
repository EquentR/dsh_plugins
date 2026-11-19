import test from 'node:test'
import assert from 'node:assert/strict'

import { createMailService } from '../lib/mails.js'
import { createIndexStore } from '../lib/store.js'
import { createDispatcher, PROTOCOL_VERSION } from '../lib/dispatch.js'

const account = { id: 'a1', label: '工作邮箱', address: 'someone@corp.example', enabled: true, aiEnabled: true }

function harness({ body, unavailable = false } = {}) {
  const store = createIndexStore()
  store.upsertMails('a1', 'INBOX', [
    { uid: 1, subject: '一', from: { name: '甲', address: 'a@corp.example' }, date: '2026-11-01T01:00:00.000Z', snippet: '第一封' },
    { uid: 2, subject: '二', from: { name: '乙', address: 'b@corp.example' }, date: '2026-11-02T01:00:00.000Z', snippet: '第二封', hasAttachments: true },
  ])

  const service = createMailService({
    store,
    accounts: () => [account],
    readBody: async () => (unavailable ? undefined : (body ?? { text: '正文', html: '<p>正文</p>' })),
  })

  return { store, service, dispatch: createDispatcher({ ops: service.ops }) }
}

function call(dispatch, op, extra = {}) {
  return dispatch({ v: PROTOCOL_VERSION, op, ...extra })
}

test('the list op pages and filters through the same contract the UI uses', async () => {
  const { dispatch } = harness()

  const response = await call(dispatch, 'mails.list', { accountId: 'a1', limit: 1, offset: 0 })

  assert.equal(response.ok, true)
  assert.equal(response.value.total, 2)
  assert.equal(response.value.mails.length, 1)
  assert.equal(response.value.mails[0].uid, 2)
})

test('the list op refuses an unknown account', async () => {
  const { dispatch } = harness()

  const response = await call(dispatch, 'mails.list', { accountId: 'nope' })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'not_found')
})

test('the detail op returns sanitized html that cannot run script', async () => {
  const { dispatch } = harness({
    body: {
      text: '正文',
      html: '<div onclick="steal()">正文<script>alert(1)</script><a href="javascript:evil()">点我</a></div>',
    },
  })

  const response = await call(dispatch, 'mails.get', { accountId: 'a1', folder: 'INBOX', uid: 1 })

  assert.equal(response.ok, true)
  const html = response.value.html
  assert.ok(!/<script/iu.test(html), 'script tags must be gone')
  assert.ok(!/onclick/iu.test(html), 'event attributes must be gone')
  assert.ok(!/javascript:/iu.test(html), 'javascript: links must be gone')
  assert.ok(/正文/u.test(html), 'the legitimate text must survive')
})

test('the detail op keeps tables and inline style, which mail depends on', async () => {
  const { dispatch } = harness({
    body: {
      text: '表',
      html: '<table><tr><td style="color:#333">单元格</td></tr></table>',
    },
  })

  const response = await call(dispatch, 'mails.get', { accountId: 'a1', folder: 'INBOX', uid: 1 })

  assert.match(response.value.html, /<table>/iu)
  assert.match(response.value.html, /color:\s*#333/iu)
})

test('the detail op reports an unavailable body instead of pretending it is empty', async () => {
  const { dispatch } = harness({ unavailable: true })

  const response = await call(dispatch, 'mails.get', { accountId: 'a1', folder: 'INBOX', uid: 1 })

  assert.equal(response.ok, true)
  assert.equal(response.value.bodyAvailable, false)
  assert.equal(response.value.html, null)
})

test('the detail op lists attachments without downloading them', async () => {
  const { dispatch } = harness({
    body: {
      text: '正文',
      html: '<p>正文</p>',
      attachments: [{ filename: '工资单.pdf', size: 1234, contentType: 'application/pdf' }],
    },
  })

  const response = await call(dispatch, 'mails.get', { accountId: 'a1', folder: 'INBOX', uid: 2 })

  assert.equal(response.value.attachments.length, 1)
  assert.equal(response.value.attachments[0].filename, '工资单.pdf')
  assert.ok(!('content' in response.value.attachments[0]), 'attachment bytes must not be returned')
})

test('the detail op carries the headers the reader shows', async () => {
  const { dispatch } = harness()

  const response = await call(dispatch, 'mails.get', { accountId: 'a1', folder: 'INBOX', uid: 1 })

  assert.equal(response.value.headers.from.address, 'a@corp.example')
  assert.equal(response.value.headers.subject, '一')
  assert.equal(response.value.headers.date, '2026-11-01T01:00:00.000Z')
})

test('a missing mail is reported as not found', async () => {
  const { dispatch } = harness()

  const response = await call(dispatch, 'mails.get', { accountId: 'a1', folder: 'INBOX', uid: 999 })

  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'not_found')
})

test('an inline cid image is resolved to its bytes instead of left dangling', async () => {
  const { dispatch } = harness({
    body: {
      text: '正文',
      html: '<p>正文</p><img src="cid:logo@corp.example">',
      inlineImages: [{ cid: 'logo@corp.example', dataUrl: 'data:image/png;base64,iVBORw0KGgo=' }],
    },
  })

  const response = await call(dispatch, 'mails.get', { accountId: 'a1', folder: 'INBOX', uid: 2 })

  assert.equal(response.ok, true)
  assert.match(response.value.html, /src="data:image\/png;base64,/u)
  assert.ok(!/cid:logo/u.test(response.value.html), 'the cid reference must not survive to the browser')
})

test('a data: url is only allowed on images, never on a link', async () => {
  const { dispatch } = harness({
    body: {
      text: 'x',
      html: '<a href="data:text/html;base64,PHNjcmlwdD4=">点我</a><img src="data:image/png;base64,AAA">',
    },
  })

  const response = await call(dispatch, 'mails.get', { accountId: 'a1', folder: 'INBOX', uid: 1 })

  assert.ok(!/href="data:/iu.test(response.value.html), 'a data: link is an executable document')
  assert.match(response.value.html, /src="data:image\/png/u, 'an inline image is legitimate')
})

test('the detail op lists the links so the reader can warn before opening them', async () => {
  const { dispatch } = harness({
    body: {
      text: 'x',
      html: '<p><a href="https://bank.example/login">公司门户</a> 和 <a href="mailto:hr@corp.example">HR</a></p>',
    },
  })

  const response = await call(dispatch, 'mails.get', { accountId: 'a1', folder: 'INBOX', uid: 1 })

  assert.equal(response.ok, true)
  const external = response.value.links.filter((link) => link.external)
  assert.equal(external.length, 1)
  assert.equal(external[0].href, 'https://bank.example/login')
  assert.equal(external[0].text, '公司门户')

  const mailto = response.value.links.filter((link) => !link.external)
  assert.equal(mailto.length, 1, 'a mailto link is not an external web link')
})

test('a javascript: link never reaches the link list', async () => {
  const { dispatch } = harness({
    body: { text: 'x', html: '<p><a href="javascript:alert(1)">点我</a></p>' },
  })

  const response = await call(dispatch, 'mails.get', { accountId: 'a1', folder: 'INBOX', uid: 1 })

  assert.deepEqual(response.value.links, [])
})

test('the badge counts unread mail and open todos together', async () => {
  const store = createIndexStore()
  store.upsertMails('a1', 'INBOX', [
    { uid: 1, subject: 'a', from: { address: 'a@b.c' }, date: '2026-11-01T00:00:00.000Z', flags: [] },
    { uid: 2, subject: 'b', from: { address: 'a@b.c' }, date: '2026-11-02T00:00:00.000Z', flags: ['\\Seen'] },
  ])

  const service = createMailService({
    store,
    accounts: () => [account],
    readBody: async () => undefined,
    todos: { countOpen: () => 3, countOverdue: () => 1 },
  })
  const dispatch = createDispatcher({ ops: service.ops })

  const response = await call(dispatch, 'badge.get', { accountId: 'a1' })

  assert.equal(response.ok, true)
  assert.equal(response.value.unread, 1)
  assert.equal(response.value.openTodos, 3)
  assert.equal(response.value.overdueTodos, 1)
  assert.equal(response.value.total, 4)
})
