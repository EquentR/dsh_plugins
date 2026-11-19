window.__ModuleLoader__.load({
	id: "@dsh-plugins/mail-workbench",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let React = require("react");
/**
 * Mail Workbench — Client half.
 *
 * A hand-written `__ModuleLoader__` module with no build step, matching the
 * other plugins in this repository. React comes from the browser module table;
 * nothing here imports a Harness Client package.
 *
 * Two surfaces are registered under the same panel id: the central panel in
 * `main`, and the sidebar entry in `sidebar.panellist`. The sidebar icon also
 * carries the badge, so "is there anything waiting" is visible without opening
 * the panel.
 */

const { useState, useEffect, useMemo, useRef, useCallback } = React
const h = React.createElement

const PANEL_ID = 'mail-workbench'
const RPC_CHANNEL = 'mail-workbench'
const PROTOCOL_VERSION = 1
const PAGE_SIZE = 50
/** Where the Host serves proxied remote images, matching `lib/assets.js`. */
const ASSET_ROUTE = '/api/mail-workbench.asset'
const LOCALE_NS = 'mail-workbench'

/**
 * Flattened copy of locale/*.json, embedded because the browser module cannot
 * read package files at runtime. `locale/*.json` stays the inventory metadata
 * (title/description) the plugin list reads on the Host side.
 */
const ZH_DICT = {
  "panel": "邮件",
  "title": "邮件工作台",
  "emptyTitle": "还没有配置账号",
  "emptyBody": "在下面的设置里添加你的邮箱。在你启用本插件之前，不会拉取任何邮件，也不会做任何分析。",
  "emptyAccountAction": "添加账号",
  "loading": "加载中…",
  "list.title": "邮件",
  "list.search": "搜索邮件",
  "list.searchPlaceholder": "搜索主题、发件人或正文片段",
  "list.unreadOnly": "只看未读",
  "list.withAttachments": "只看带附件",
  "list.empty": "还没有邮件",
  "list.emptyBody": "运行一次同步来拉取收件箱。",
  "list.noResults": "没有匹配的邮件",
  "list.sync": "立即同步",
  "list.syncing": "同步中…",
  "list.lastSync": "上次同步",
  "list.never": "从未",
  "list.unread": "未读",
  "list.attachment": "附件",
  "list.important": "重要",
  "list.loadMore": "加载更多",
  "list.syncFailed": "同步失败",
  "reader.noSelection": "选择一封邮件开始阅读",
  "reader.from": "发件人",
  "reader.to": "收件人",
  "reader.cc": "抄送",
  "reader.date": "时间",
  "reader.headers": "邮件头",
  "reader.bodyUnavailable": "正文未能获取",
  "reader.bodyUnavailableHint": "请在 Outlook 里查看这封邮件，或同步后重试。",
  "reader.showImages": "显示图片",
  "reader.imagesHidden": "远程图片在你主动加载之前一律被阻止。",
  "reader.attachments": "附件",
  "reader.attachmentHint": "这里只列出附件清单，本插件从不下载附件。",
  "reader.linkConfirm": "要打开这个链接吗？",
  "reader.links": "这封邮件里的链接",
  "reader.linkHint": "正文在沙箱里渲染，因此这里列出链接的真实地址。",
  "reader.confirmOpen": "在新标签页打开",
  "reader.openLink": "打开",
  "reader.cancel": "取消",
  "analysis.title": "AI 分析",
  "analysis.analyse": "分析",
  "analysis.analyseSelected": "分析所选邮件",
  "analysis.reanalyse": "重新分析",
  "analysis.summary": "摘要",
  "analysis.replyHint": "回复建议",
  "analysis.todos": "待办",
  "analysis.questions": "待答问题",
  "analysis.modelNote": "以下内容由模型生成，不是邮件原文。",
  "analysis.truncated": "正文在被送出前已被截断。",
  "analysis.cached": "来自缓存",
  "analysis.failed": "分析失败",
  "gate.title": "确认要送去模型的内容",
  "gate.intro": "以下邮件会被发送给所选模型。请先确认到底有什么会离开这台机器。",
  "gate.fields": "拟发送字段",
  "gate.fieldSubject": "主题",
  "gate.fieldBody": "正文",
  "gate.model": "模型",
  "gate.selectAll": "全选已通过的",
  "gate.deselectAll": "全部取消",
  "gate.defaultSelected": "默认勾选",
  "gate.defaultHeld": "需要你确认",
  "gate.stateHeld": "命中关键词",
  "gate.stateunchecked": "未检查",
  "gate.reasonBodyUnavailable": "正文未获取",
  "gate.reasonRulesDisabled": "隐私规则已停用",
  "gate.reasonNoKeywords": "没有启用的关键词",
  "gate.reasonNoScope": "未选择匹配范围",
  "gate.reasonCheckFailed": "检查失败",
  "gate.hits": "命中",
  "gate.warning": "关键词匹配不是完整的隐私保护。",
  "gate.chainNote": "请求还会经过 DSH 的模型拦截链与模型服务方。",
  "gate.confirm": "送出并分析",
  "gate.override": "仍然送出",
  "gate.overrideNote": "送出闸门未放行的邮件，会记为一次主动覆盖。",
  "gate.cancel": "取消",
  "privacy.title": "隐私规则",
  "privacy.enabled": "筛查外发内容",
  "privacy.keywords": "关键词",
  "privacy.keywordPlaceholder": "添加关键词",
  "privacy.add": "添加",
  "privacy.remove": "移除",
  "privacy.scope": "匹配范围",
  "privacy.scopeSubject": "主题",
  "privacy.scopeBody": "正文",
  "privacy.scopeBoth": "主题与正文",
  "privacy.scopeNone": "未选择",
  "privacy.save": "保存规则",
  "privacy.saved": "已保存",
  "privacy.offNote": "筛查关闭时，所有邮件都视为未检查，永远不会被默认勾选。",
  "todos.title": "待办",
  "todos.empty": "没有待办",
  "todos.due": "截止",
  "todos.overdue": "已逾期",
  "todos.done": "完成",
  "todos.add": "新增待办",
  "todos.placeholder": "要做什么？",
  "todos.duePlaceholder": "什么时候，例如 本周五",
  "todos.source": "来源邮件",
  "todos.manual": "你手动添加",
  "todos.fromAi": "来自分析",
  "account.title": "账号",
  "account.templateExchange": "按 Exchange 模板预填",
  "account.label": "名称",
  "account.address": "邮箱地址",
  "account.imapHost": "IMAP 主机",
  "account.imapPort": "IMAP 端口",
  "account.smtpHost": "SMTP 主机",
  "account.smtpPort": "SMTP 端口",
  "account.username": "用户名",
  "account.usernameDomain": "域\\用户",
  "account.usernameUpn": "用户@域",
  "account.password": "密码或应用专用密码",
  "account.passwordSaved": "已保存密码",
  "account.security": "证书信任",
  "account.securitySystem": "系统信任库",
  "account.securityPinned": "仅信任此证书",
  "account.securityInsecure": "不校验（不建议）",
  "account.pinned": "证书（PEM）",
  "account.fingerprint": "SHA-256 指纹",
  "account.risky": "不校验证书",
  "account.riskHint": "该账号接受任意服务器证书，因此密码传输时没有任何服务器身份保证。",
  "account.list": "已配置的账号",
  "account.disabled": "已停用",
  "account.removeConfirmAction": "仍然删除",
  "account.syncRange": "同步最近 N 天",
  "account.ai": "允许 AI 分析",
  "account.save": "保存账号",
  "account.test": "测试连接",
  "account.disable": "停用",
  "account.enable": "启用",
  "account.remove": "删除账号",
  "account.removeConfirm": "删除该账号会同时删除本地索引与已保存的凭据。继续？",
  "account.passwordNote": "凭据保存在本机的 DSH 凭据文件中，该文件是明文，同用户的进程都能读取。建议使用应用专用密码。",
  "account.required": "必填",
  "account.groupBasic": "邮箱",
  "account.protocol": "邮件协议",
  "account.protocolImap": "IMAP / SMTP",
  "account.advanced": "高级选项",
  "account.labelPlaceholder": "给这个邮箱起个名字",
  "account.smtpHostPlaceholder": "留空则与 IMAP 主机相同",
  "account.groupServer": "服务器",
  "account.groupLogin": "登录",
  "account.groupTrust": "证书与同步",
  "account.usernameFormat": "用户名格式",
  "account.saving": "保存中…",
  "account.testing": "检测中…",
  "account.cardTitle": "连接你的邮箱",
  "account.cardSub": "只需要邮箱地址、邮件服务器、用户名和密码。端口与证书等默认值已按常见配置填好。",
  "diagnose.title": "连接检测",
  "diagnose.dns": "域名解析",
  "diagnose.tcp": "网络",
  "diagnose.tls": "证书",
  "diagnose.auth": "登录",
  "diagnose.fetch": "收件箱",
  "diagnose.pass": "通过",
  "diagnose.fail": "失败",
  "diagnose.skipped": "未执行",
  "diagnose.run": "开始检测",
  "badge.unread": "未读",
  "badge.todos": "待办",
  "error.generic": "出错了",
  "error.transport": "Harness 无法访问插件",
  "error.not_found": "找不到",
  "error.bad_request": "请求无效",
  "error.denied": "不被允许",
  "error.gated": "这封邮件未获准用于分析",
  "error.conflict": "已经在运行",
  "error.unavailable": "暂时不可用",
  "error.internal": "插件处理该请求时失败"
}

const EN_DICT = {
  "panel": "Mail",
  "title": "Mail workbench",
  "emptyTitle": "No account yet",
  "emptyBody": "Add your mailbox in the settings below. Nothing is fetched and nothing is analysed until you turn this plugin on.",
  "emptyAccountAction": "Add an account",
  "loading": "Loading…",
  "list.title": "Mail",
  "list.search": "Search mail",
  "list.searchPlaceholder": "Search subject, sender or snippet",
  "list.unreadOnly": "Unread only",
  "list.withAttachments": "With attachments",
  "list.empty": "No mail yet",
  "list.emptyBody": "Run a sync to pull the inbox.",
  "list.noResults": "Nothing matched that search",
  "list.sync": "Sync now",
  "list.syncing": "Syncing…",
  "list.lastSync": "Last sync",
  "list.never": "Never",
  "list.unread": "Unread",
  "list.attachment": "Attachment",
  "list.important": "Important",
  "list.loadMore": "Load more",
  "list.syncFailed": "Sync failed",
  "reader.noSelection": "Select a mail to read it",
  "reader.from": "From",
  "reader.to": "To",
  "reader.cc": "Cc",
  "reader.date": "Date",
  "reader.headers": "Headers",
  "reader.bodyUnavailable": "The body could not be fetched",
  "reader.bodyUnavailableHint": "Open the mail in Outlook, or run a sync and try again.",
  "reader.showImages": "Show images",
  "reader.imagesHidden": "Remote images are blocked until you ask for them.",
  "reader.attachments": "Attachments",
  "reader.attachmentHint": "Attachments are listed only; this plugin never downloads them.",
  "reader.linkConfirm": "Open this link?",
  "reader.links": "Links in this mail",
  "reader.linkHint": "The message body is sandboxed, so its links are listed here with their real address.",
  "reader.confirmOpen": "Open in a new tab",
  "reader.openLink": "Open",
  "reader.cancel": "Cancel",
  "analysis.title": "AI analysis",
  "analysis.analyse": "Analyse",
  "analysis.analyseSelected": "Analyse selected",
  "analysis.reanalyse": "Analyse again",
  "analysis.summary": "Summary",
  "analysis.replyHint": "Suggested reply",
  "analysis.todos": "Actions",
  "analysis.questions": "Open questions",
  "analysis.modelNote": "Produced by a model, not part of the mail.",
  "analysis.truncated": "The body was truncated before it was sent.",
  "analysis.cached": "From cache",
  "analysis.failed": "Analysis failed",
  "gate.title": "Confirm before sending to the model",
  "gate.intro": "These mails will be sent to the selected model. Review what leaves this machine.",
  "gate.fields": "Fields to send",
  "gate.fieldSubject": "Subject",
  "gate.fieldBody": "Body text",
  "gate.model": "Model",
  "gate.selectAll": "Select all cleared",
  "gate.deselectAll": "Select none",
  "gate.defaultSelected": "Selected by default",
  "gate.defaultHeld": "Needs your confirmation",
  "gate.stateHeld": "Matched a keyword",
  "gate.stateunchecked": "Not checked",
  "gate.reasonBodyUnavailable": "Body not fetched",
  "gate.reasonRulesDisabled": "Privacy rules are off",
  "gate.reasonNoKeywords": "No keywords are active",
  "gate.reasonNoScope": "No match scope chosen",
  "gate.reasonCheckFailed": "The check failed",
  "gate.hits": "Matched",
  "gate.warning": "Keyword matching is not complete privacy protection.",
  "gate.chainNote": "The request also passes through the Harness model interceptor chain and the model provider.",
  "gate.confirm": "Send and analyse",
  "gate.override": "Send anyway",
  "gate.overrideNote": "Sends a mail the gate did not clear. Recorded as an override.",
  "gate.cancel": "Cancel",
  "privacy.title": "Privacy rules",
  "privacy.enabled": "Screen outgoing content",
  "privacy.keywords": "Keywords",
  "privacy.keywordPlaceholder": "Add a keyword",
  "privacy.add": "Add",
  "privacy.remove": "Remove",
  "privacy.scope": "Match in",
  "privacy.scopeSubject": "Subject",
  "privacy.scopeBody": "Body",
  "privacy.scopeBoth": "Subject and body",
  "privacy.scopeNone": "Not chosen",
  "privacy.save": "Save rules",
  "privacy.saved": "Saved",
  "privacy.offNote": "With screening off, every mail counts as not checked and is never pre-selected.",
  "todos.title": "Actions",
  "todos.empty": "Nothing to do",
  "todos.due": "Due",
  "todos.overdue": "Overdue",
  "todos.done": "Done",
  "todos.add": "Add an action",
  "todos.placeholder": "What needs doing?",
  "todos.duePlaceholder": "When, e.g. 本周五",
  "todos.source": "Source mail",
  "todos.manual": "Added by you",
  "todos.fromAi": "From analysis",
  "account.title": "Account",
  "account.templateExchange": "Fill from Exchange template",
  "account.label": "Name",
  "account.address": "Address",
  "account.imapHost": "IMAP host",
  "account.imapPort": "IMAP port",
  "account.smtpHost": "SMTP host",
  "account.smtpPort": "SMTP port",
  "account.username": "Username",
  "account.usernameDomain": "DOMAIN\\user",
  "account.usernameUpn": "user@domain",
  "account.password": "Password or app password",
  "account.passwordSaved": "A password is stored",
  "account.security": "Certificate trust",
  "account.securitySystem": "System trust store",
  "account.securityPinned": "Trust this certificate only",
  "account.securityInsecure": "Do not verify (not recommended)",
  "account.pinned": "Certificate (PEM)",
  "account.fingerprint": "SHA-256 fingerprint",
  "account.risky": "Does not verify the certificate",
  "account.riskHint": "This account accepts any server certificate, so the password travels with no assurance about the server.",
  "account.list": "Configured accounts",
  "account.disabled": "Disabled",
  "account.removeConfirmAction": "Delete anyway",
  "account.syncRange": "Sync the last N days",
  "account.ai": "Allow AI analysis",
  "account.save": "Save account",
  "account.test": "Test connection",
  "account.disable": "Disable",
  "account.enable": "Enable",
  "account.remove": "Delete account",
  "account.removeConfirm": "Deleting this account also deletes its local index and its stored credential. Continue?",
  "account.passwordNote": "The credential is stored in the local DSH credential file, which is plain text on this machine and readable by processes running as you. Prefer an app-specific password.",
  "account.required": "Required",
  "account.groupBasic": "Mailbox",
  "account.protocol": "Protocol",
  "account.protocolImap": "IMAP / SMTP",
  "account.advanced": "Advanced options",
  "account.labelPlaceholder": "A name for this mailbox",
  "account.smtpHostPlaceholder": "Leave empty to use the IMAP host",
  "account.groupServer": "Servers",
  "account.groupLogin": "Sign-in",
  "account.groupTrust": "Certificate and sync",
  "account.usernameFormat": "Username format",
  "account.saving": "Saving…",
  "account.testing": "Checking…",
  "account.cardTitle": "Connect your mailbox",
  "account.cardSub": "You only need the address, the mail server, the username and the password. Ports and certificates already default to the common values.",
  "diagnose.title": "Connection check",
  "diagnose.dns": "Name resolution",
  "diagnose.tcp": "Network",
  "diagnose.tls": "Certificate",
  "diagnose.auth": "Sign-in",
  "diagnose.fetch": "Inbox",
  "diagnose.pass": "Passed",
  "diagnose.fail": "Failed",
  "diagnose.skipped": "Not reached",
  "diagnose.run": "Run check",
  "badge.unread": "Unread",
  "badge.todos": "Open actions",
  "error.generic": "Something went wrong",
  "error.transport": "The Harness could not reach the plugin",
  "error.not_found": "Not found",
  "error.bad_request": "That request was not valid",
  "error.denied": "Not allowed",
  "error.gated": "This mail was not cleared for analysis",
  "error.conflict": "Already running",
  "error.unavailable": "Not available right now",
  "error.internal": "The plugin failed to handle that"
}

function applyParams(template, params) {
  if (typeof template !== 'string') return String(template ?? '')
  if (params === undefined || params === null) return template
  return template.replace(/\{(\w+)\}/gu, (match, name) => (name in params ? String(params[name]) : match))
}
/**
 * Which rows to render for a scrolled viewport.
 *
 * Pure on purpose: the list has to stay smooth with thousands of rows, and the
 * only part of that worth testing is the arithmetic. `overscan` rows are added
 * on each side so a fast scroll does not show blank space.
 */
function visibleRange({ scrollTop = 0, viewportHeight = 0, rowHeight = 64, total = 0, overscan = 4 } = {}) {
  if (total <= 0) return { start: 0, end: 0, padTop: 0, padBottom: 0 }
  const height = Math.max(1, rowHeight)
  const first = Math.floor(Math.max(0, scrollTop) / height)
  const visible = Math.ceil(Math.max(0, viewportHeight) / height) + 1
  const start = Math.max(0, Math.min(total, first - overscan))
  const end = Math.max(start, Math.min(total, first + visible + overscan))
  return { start, end, padTop: start * height, padBottom: (total - end) * height }
}

/** Is this link something the reader should be warned about before opening? */
function isExternalHref(href) {
  if (typeof href !== 'string') return false
  const value = href.trim().toLowerCase()
  if (value === '') return false
  if (value.startsWith('mailto:')) return false
  return value.startsWith('http://') || value.startsWith('https://')
}

/**
 * Where the keyboard cursor lands after an arrow key.
 *
 * `null` means "nothing selected yet", which is different from row 0: the first
 * keypress should select the first row rather than move from an imaginary
 * selection.
 */
function nextIndex({ current = null, delta = 1, total = 0 } = {}) {
  if (!Number.isInteger(total) || total <= 0) return null
  if (!Number.isInteger(current)) return delta >= 0 ? 0 : total - 1
  const next = current + delta
  if (next < 0) return 0
  if (next > total - 1) return total - 1
  return next
}

/**
 * Route a mail's remote images through the Host proxy.
 *
 * With `allow: false` a remote `src` is replaced by an empty value so the
 * browser requests nothing at all — the CSP already blocks it, but leaving the
 * URL in the document would still leak it into the DOM. With `allow: true` the
 * source is rewritten to the proxy, which applies the SSRF checks.
 *
 * Inline `data:` sources are left alone: they are already here.
 */
function rewriteRemoteImages(html, { assetPath, allow = false } = {}) {
  if (typeof html !== 'string' || html === '') return html

  return html.replace(/(<img\b[^>]*?\bsrc\s*=\s*")([^"]*)(")/giu, (whole, open, source, close) => {
    const value = source.trim()
    const lower = value.toLowerCase()
    if (lower.startsWith('data:') || lower.startsWith('cid:')) return whole
    if (!lower.startsWith('http://') && !lower.startsWith('https://')) return whole

    if (allow !== true) return `${open}${close}`
    return `${open}${assetPath}?u=${encodeURIComponent(value)}${close}`
  })
}

const CSS = `
.mw-root{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr);height:100%;min-height:0;font-size:13px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base)}
.mw-bar{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l2);min-width:0;flex-wrap:wrap}
.mw-body{display:grid;grid-template-columns:minmax(220px,320px) minmax(0,1fr);min-height:0;overflow:hidden}
.mw-body.mw-with-side{grid-template-columns:minmax(220px,320px) minmax(0,1fr) minmax(240px,320px)}
@container (max-width: 720px){.mw-body{grid-template-columns:minmax(0,1fr)}.mw-list.mw-hidden{display:none}.mw-reader.mw-hidden{display:none}}
.mw-list{border-right:1px solid var(--dsw-alias-border-l2);overflow:auto;min-height:0}
.mw-reader{overflow:auto;min-height:0;padding:12px 16px}
.mw-side{border-left:1px solid var(--dsw-alias-border-l2);overflow:auto;min-height:0;padding:10px 12px}
.mw-row{display:block;width:100%;text-align:left;padding:8px 12px;border:0;border-bottom:1px solid var(--dsw-alias-border-l1);background:transparent;color:inherit;cursor:pointer;font:inherit}
.mw-row:hover{background:var(--dsw-alias-bg-layer-2)}
.mw-row[aria-selected="true"]{background:var(--dsw-alias-bg-layer-2);box-shadow:inset 3px 0 0 var(--dsw-alias-brand-primary)}
.mw-row-top{display:flex;gap:6px;align-items:baseline;justify-content:space-between}
.mw-subject{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mw-meta{color:var(--dsw-alias-label-secondary);font-size:11px;white-space:nowrap}
.mw-snippet{color:var(--dsw-alias-label-secondary);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mw-flags{display:flex;gap:4px;align-items:center}
.mw-dot{width:6px;height:6px;border-radius:999px;background:var(--dsw-alias-brand-primary);flex:0 0 auto}
.mw-tag{font-size:10px;line-height:16px;padding:0 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
.mw-btn{font:inherit;padding:4px 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:inherit;cursor:pointer}
.mw-btn:hover{background:var(--dsw-alias-bg-layer-1)}
.mw-btn:disabled{cursor:default;opacity:.55}
.mw-btn-primary{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}
.mw-btn-primary:hover{background:var(--dsw-alias-bg-layer-1)}
.mw-input{font:inherit;padding:4px 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:inherit;min-width:0}
.mw-check{display:inline-flex;gap:6px;align-items:center;color:var(--dsw-alias-label-secondary);cursor:pointer}
.mw-empty{padding:32px 16px;color:var(--dsw-alias-label-secondary);text-align:center}
.mw-title{font-size:15px;font-weight:600;margin:0 0 4px}
.mw-section{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);text-transform:uppercase;letter-spacing:.04em;margin:14px 0 6px}
.mw-frame{width:100%;min-height:320px;border:0;border-radius:8px;background:#fff}
.mw-dim{color:var(--dsw-alias-label-secondary);opacity:.75}
.mw-error{margin:8px 12px;padding:8px 10px;border-radius:6px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--dsw-alias-state-error-primary)}
.mw-listitem{display:flex;gap:8px;align-items:center;padding:4px 0}
.mw-overdue{color:var(--dsw-alias-state-error-primary)}
.mw-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.mw-step{display:flex;gap:8px;align-items:center;padding:3px 0}
.mw-step-pass{color:var(--dsw-alias-state-success-primary)}
.mw-step-fail{color:var(--dsw-alias-state-error-primary)}
.mw-dialog-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.42);display:flex;align-items:center;justify-content:center;padding:24px;z-index:2147483000}
.mw-dialog{width:min(680px,100%);max-height:80vh;overflow:auto;border-radius:12px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:18px 20px;box-shadow:0 18px 48px rgba(0,0,0,.28)}
.mw-dialog h2{font-size:16px;margin:0 0 6px}
.mw-warn{padding:8px 10px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);font-size:12px;color:var(--dsw-alias-label-secondary);margin:10px 0}
/* Settings layout: a constrained column of grouped rows, so the form reads as
   a settings page instead of a full-bleed spreadsheet. */
.mw-form-wrap{max-width:560px;margin:0 auto;padding:22px 24px 26px;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1)}
.mw-card-head{font-size:15px;font-weight:600;margin:0 0 4px}
.mw-card-sub{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6;margin:0 0 18px}
.mw-group{margin:0 0 16px;padding:0 0 14px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.mw-group:last-child{border-bottom:0;margin-bottom:0;padding-bottom:0}
.mw-group-title{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.06em;text-transform:uppercase;margin:0 0 10px}
.mw-form{display:grid;grid-template-columns:88px minmax(0,1fr);gap:10px 14px;align-items:center}
.mw-field{display:contents}
.mw-field-label{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mw-static{font-size:12px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.mw-span-all{grid-column:1 / -1}
.mw-disclosure{display:flex;align-items:center;gap:6px;width:100%;padding:6px 0;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:600;cursor:pointer;text-align:left}
.mw-disclosure:hover{color:var(--dsw-alias-label-primary)}
.mw-disclosure-caret{width:12px;display:inline-block}
.mw-input{margin:0;box-sizing:border-box;width:100%}
input.mw-input,select.mw-input,textarea.mw-input{height:30px;padding:0 8px;font:inherit;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}
textarea.mw-input{height:auto;padding:6px 8px;line-height:1.5;resize:vertical}
input.mw-input:focus-visible,select.mw-input:focus-visible,textarea.mw-input:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.mw-note{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.6;margin:8px 0 0;opacity:.85}
.mw-chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0}
.mw-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 4px 2px 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);font-size:12px}
.mw-chip-x{border:0;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font:inherit;line-height:1;padding:2px 4px;border-radius:999px}
.mw-chip-x:hover{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
.mw-step-name{min-width:88px;color:var(--dsw-alias-label-secondary)}
`

/**
 * Turn whatever the carrier resolved to into this plugin's own envelope.
 *
 * `connection.rpc.call` resolves to the ALREADY-NORMALIZED handler result —
 * exactly `{ ok: true, value }` or `{ ok: false, error }` — which is what this
 * plugin's route returns. Reading `.value` of that object again lands on the
 * business payload and reports a perfectly good response as a transport
 * failure, which is exactly the bug this function exists to prevent.
 *
 * A plugin that wraps its own envelope one level deeper is still supported: if
 * the carrier has no boolean `ok`, its `value` is taken as the envelope.
 */
function readEnvelope(carrier) {
  if (carrier === null || carrier === undefined || typeof carrier !== 'object') return undefined
  if (typeof carrier.ok === 'boolean') return carrier
  const inner = carrier.value
  if (inner !== null && inner !== undefined && typeof inner === 'object' && typeof inner.ok === 'boolean') return inner
  return undefined
}

/**
 * A remembered form draft.
 *
 * Kept in `localStorage` rather than the Host: it is a half-typed form, not
 * account data, and it must not reach the index or the credential store. The
 * password field is never written here.
 */
const DRAFT_KEY = 'mail-workbench.draft.v1'

const DRAFT_DEFAULTS = Object.freeze({
  label: '', address: '', imapHost: '', imapPort: 993, smtpHost: '', smtpPort: 587,
  username: '', usernameFormat: 'domain', security: 'system-ca', pinnedCertificate: '',
  syncRangeDays: 30, aiEnabled: true,
})

const draftStore = {
  read() {
    try {
      const raw = window.localStorage?.getItem(DRAFT_KEY)
      if (typeof raw !== 'string' || raw === '') return {}
      const parsed = JSON.parse(raw)
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
      // Only known fields, and never anything password-shaped.
      const clean = {}
      for (const key of Object.keys(DRAFT_DEFAULTS)) {
        if (Object.hasOwn(parsed, key) && parsed[key] !== undefined) clean[key] = parsed[key]
      }
      return clean
    } catch {
      return {}
    }
  },
  write(form) {
    try {
      const clean = {}
      for (const key of Object.keys(DRAFT_DEFAULTS)) clean[key] = form[key]
      window.localStorage?.setItem(DRAFT_KEY, JSON.stringify(clean))
    } catch {
      // A full or disabled storage must not break the form.
    }
  },
  clear() {
    try {
      window.localStorage?.removeItem(DRAFT_KEY)
    } catch {
      // ignore
    }
  },
}

/** A short, safe description of a carrier result, for the error line. */
function describeCarrier(carrier) {
  if (carrier === undefined) return 'undefined'
  if (carrier === null) return 'null'
  const type = typeof carrier
  if (type !== 'object') return type
  const keys = Object.keys(carrier)
  const okType = typeof carrier.ok
  const valueType = carrier.value === null ? 'null' : typeof carrier.value
  return `keys=${keys.slice(0, 6).join(',') || 'none'};ok=${okType};value=${valueType}`
}

function errorText(code, message) {
  if (typeof message === 'string' && message !== '') return typeof code === 'string' ? `${message}（${code}）` : message
  if (typeof code === 'string' && code !== '') return code
  return '出了点问题'
}

/** One carrier over the shared `/api` channel. */
function makeClient(connection, t) {
  async function call(op, payload = {}, signal) {
    // `rpc.call` REJECTS when the Host answers with an error status (401 from an
    // auth layer, 404 for an unregistered route, a dropped socket). Without this
    // catch the rejection escaped into the click handler, so `setSaving(false)`
    // never ran and the button stayed disabled with no message on screen.
    let carrier
    try {
      carrier = await connection.rpc.call(
        '/api',
        RPC_CHANNEL,
        { v: PROTOCOL_VERSION, op, ...payload },
        signal,
      )
    } catch (cause) {
      return {
        ok: false,
        error: {
          // Distinct from the shape failure below on purpose: "the call threw"
          // and "the call answered something unexpected" need different fixes,
          // and identical text made them impossible to tell apart.
          code: 'transport.unreachable',
          message: `${t('error.transport')}［请求未送达］${String(cause?.message ?? cause ?? '')}`.trim(),
        },
      }
    }

    // `rpc.call` resolves to the already-normalized handler result, which is this
    // plugin's own `{ ok, value } | { ok, error }` envelope.
    const envelope = readEnvelope(carrier)
    if (envelope === undefined) {
      // Say what actually arrived. Without this the only visible symptom is
      // "transport", which cannot be told apart from a 404, an auth rejection or
      // a shape mismatch.
      return {
        ok: false,
        error: {
          code: 'transport.unexpected',
          message: `${t('error.transport')}［响应形状不符］[${describeCarrier(carrier)}]`,
        },
      }
    }
    return envelope
  }

  return {
    call,
    list: (params, signal) => call('mails.list', params, signal),
    get: (params, signal) => call('mails.get', params, signal),
    badge: (params, signal) => call('badge.get', params, signal),
    accounts: (signal) => call('accounts.list', {}, signal),
    saveAccount: (account, password) => call('accounts.save', { account, password }),
    disableAccount: (id, disabled) => call('accounts.disable', { id, disabled }),
    deleteAccount: (id) => call('accounts.delete', { id }),
    diagnose: (account, password) => call('diagnose.run', password === undefined ? { account } : { account, password }),
    sync: (accountId) => call('sync.start', { accountId }),
    syncStatus: (accountId, signal) => call('sync.status', { accountId }, signal),
    preview: (params) => call('analyze.preview', params),
    analyse: (params) => call('analyze.run', params),
    privacy: () => call('privacy.get'),
    savePrivacy: (rules) => call('privacy.put', { rules }),
    todos: (signal) => call('todos.list', {}, signal),
    createTodo: (todo) => call('todos.create', { todo }),
    patchTodo: (id, patch) => call('todos.patch', { id, ...patch }),
    audit: (accountId) => call('audit.list', { accountId }),
    fetchAsset: (url) => call('asset.fetch', { url }),
  }
}

function useClient(connection, t) {
  return useMemo(() => makeClient(connection, t), [connection, t])
}

/**
 * The badge lives outside React because the sidebar icon is a separate
 * registration from the panel: the panel computes the counts, the icon renders
 * them, and neither is an ancestor of the other.
 */
const badgeStore = {
  value: { unread: 0, openTodos: 0, overdueTodos: 0, total: 0 },
  listeners: new Set(),
  set(next) {
    badgeStore.value = next
    for (const listener of badgeStore.listeners) listener(next)
  },
  subscribe(listener) {
    badgeStore.listeners.add(listener)
    return () => badgeStore.listeners.delete(listener)
  },
}

function PanelIcon({ size = 22, active = false }) {
  const [badge, setBadge] = useState(badgeStore.value)
  useEffect(() => badgeStore.subscribe(setBadge), [])

  const total = badge?.total ?? 0
  return h('span', { style: { position: 'relative', display: 'inline-flex', width: size, height: size } },
    h('svg', {
      width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', strokeWidth: active ? 2 : 1.7,
      strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
    },
      h('rect', { x: 2.5, y: 5, width: 19, height: 14, rx: 2.5 }),
      h('path', { d: 'M3.2 6.4 12 12.7l8.8-6.3' })),
    total > 0
      ? h('span', {
        'aria-label': String(total),
        style: {
          position: 'absolute', top: -4, right: -6, minWidth: 15, height: 15, padding: '0 4px',
          borderRadius: 999, background: 'var(--dsw-alias-state-error-primary)',
          color: '#fff', fontSize: 9, lineHeight: '15px', textAlign: 'center', fontWeight: 600,
        },
      }, total > 99 ? '99+' : String(total))
      : null)
}

function MailRow({ mail, selected, focused, onSelect, t }) {
  return h('button', {
    type: 'button',
    className: 'mw-row',
    role: 'option',
    'aria-selected': selected ? 'true' : 'false',
    style: focused === true ? { outline: '2px solid var(--dsw-alias-brand-primary)', outlineOffset: -2 } : undefined,
    onClick: () => onSelect(mail),
  },
    h('span', { className: 'mw-row-top' },
      h('span', { className: 'mw-subject' }, mail.subject || '(无主题)'),
      h('span', { className: 'mw-flags' },
        mail.hasAttachments ? h('span', { className: 'mw-tag' }, t('list.attachment')) : null,
        mail.importance === 'high' ? h('span', { className: 'mw-tag' }, t('list.important')) : null,
        mail.seen ? null : h('span', { className: 'mw-dot', 'aria-label': t('list.unread') }))),
    h('span', { className: 'mw-meta' }, `${mail.fromName || mail.fromAddress} · ${formatDate(mail.date)}`),
    h('span', { className: 'mw-snippet' }, mail.snippet || ''))
}

function formatDate(value) {
  if (typeof value !== 'string') return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function ListPane({ t, client, accountId, selected, onSelect, refreshKey, onCount }) {
  const [mails, setMails] = useState([])
  const [total, setTotal] = useState(0)
  const [search, setSearch] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [withAttachments, setWithAttachments] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [offset, setOffset] = useState(0)
  const [scrollTop, setScrollTop] = useState(0)
  const [cursor, setCursor] = useState(null)
  const [viewportHeight, setViewportHeight] = useState(520)
  const scrollRef = useRef(null)

  // Track the scroller's height so the window matches what is actually on
  // screen rather than a guessed constant.
  useEffect(() => {
    const node = scrollRef.current
    if (node === null || node === undefined) return undefined
    const measure = () => setViewportHeight(node.clientHeight || 520)
    measure()
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(measure)
      observer.observe(node)
      return () => observer.disconnect()
    }
    return undefined
  }, [])

  const windowed = visibleRange({ scrollTop, viewportHeight, rowHeight: 64, total: mails.length })

  const load = useCallback(async ({ append = false, signal } = {}) => {
    if (typeof accountId !== 'string' || accountId === '') return
    setLoading(true)
    setError(null)
    const nextOffset = append ? offset : 0
    const response = await client.list({
      accountId,
      limit: PAGE_SIZE,
      offset: nextOffset,
      ...(search.trim() === '' ? {} : { search: search.trim() }),
      ...(unreadOnly ? { unreadOnly: true } : {}),
      ...(withAttachments ? { hasAttachments: true } : {}),
    }, signal)

    if (response.ok !== true) {
      setError(errorText(response.error?.code, response.error?.message))
      setLoading(false)
      return
    }
    setMails((current) => (append ? [...current, ...response.value.mails] : response.value.mails))
    setTotal(response.value.total)
    setOffset(nextOffset + response.value.mails.length)
    setLoading(false)
    if (typeof onCount === 'function') onCount(response.value.total)
  }, [accountId, client, search, unreadOnly, withAttachments, offset, onCount])

  useEffect(() => {
    const controller = new AbortController()
    void load({ signal: controller.signal })
    return () => controller.abort()
  }, [load, refreshKey])

  return h('div', { className: 'mw-list' },
    h('div', { className: 'mw-bar' },
      h('input', {
        className: 'mw-input', type: 'search', value: search,
        placeholder: t('list.searchPlaceholder'), 'aria-label': t('list.search'),
        onChange: (event) => { setOffset(0); setSearch(event.target.value) },
        style: { flex: '1 1 140px' },
      }),
      h('label', { className: 'mw-check' },
        h('input', { type: 'checkbox', checked: unreadOnly, onChange: (event) => { setOffset(0); setUnreadOnly(event.target.checked) } }),
        t('list.unreadOnly')),
      h('label', { className: 'mw-check' },
        h('input', { type: 'checkbox', checked: withAttachments, onChange: (event) => { setOffset(0); setWithAttachments(event.target.checked) } }),
        t('list.withAttachments'))),
    error !== null ? h('div', { className: 'mw-error' }, error) : null,
    mails.length === 0 && loading === false
      ? h('div', { className: 'mw-empty' },
        h('div', { className: 'mw-title' }, search.trim() === '' ? t('list.empty') : t('list.noResults')),
        h('div', null, search.trim() === '' ? t('list.emptyBody') : ''))
      : null,
    // Virtualised: only the rows in and around the viewport are mounted, with
    // spacer blocks standing in for the rest, so a long mailbox does not build
    // thousands of DOM nodes.
    h('div', {
      ref: scrollRef,
      'data-mw-scroller': '',
      tabIndex: 0,
      role: 'listbox',
      'aria-label': t('list.title'),
      style: { overflow: 'auto', maxHeight: '100%' },
      onScroll: (event) => setScrollTop(event.currentTarget.scrollTop),
      onKeyDown: (event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          const next = nextIndex({
            current: cursor,
            delta: event.key === 'ArrowDown' ? 1 : -1,
            total: mails.length,
          })
          if (next !== null) setCursor(next)
          return
        }
        if (event.key === 'Enter' && cursor !== null && mails[cursor] !== undefined) {
          event.preventDefault()
          onSelect(mails[cursor])
          return
        }
        if (event.key === 'Escape') {
          setCursor(null)
        }
      },
    },
      h('div', { style: { height: windowed.padTop } }),
      mails.slice(windowed.start, windowed.end).map((mail, offsetInWindow) => h(MailRow, {
        key: `${mail.folder}:${mail.uid}`,
        mail,
        t,
        selected: selected !== null && selected.uid === mail.uid && selected.folder === mail.folder,
        focused: cursor === windowed.start + offsetInWindow,
        onSelect,
      })),
      h('div', { style: { height: windowed.padBottom } })),
    offset < total
      ? h('div', { style: { padding: '10px 12px' } },
        h('button', { type: 'button', className: 'mw-btn', disabled: loading, onClick: () => load({ append: true }) }, t('list.loadMore')))
      : null)
}

/**
 * The links a mail contains.
 *
 * The body lives in a sandboxed frame that cannot report a click back to the
 * panel, so guarding the click itself is not possible. Listing the external
 * targets with their real address, and asking before opening one, is the honest
 * version of that guard.
 */
function MailLinks({ t, links }) {
  const [confirmHref, setConfirmHref] = useState(null)

  const external = (Array.isArray(links) ? links : []).filter((link) => isExternalHref(link.href))
  if (external.length === 0) return null

  return h('div', null,
    h('div', { className: 'mw-section' }, t('reader.links')),
    h('div', { className: 'mw-dim', style: { fontSize: 11 } }, t('reader.linkHint')),
    external.map((link) => h('div', { key: link.href, className: 'mw-listitem' },
      h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, link.text || link.href),
      h('span', { className: 'mw-meta', title: link.href, style: { maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, link.href),
      h('button', { type: 'button', className: 'mw-btn', onClick: () => setConfirmHref(link.href) }, t('reader.openLink')))),

    confirmHref !== null
      ? h('div', { className: 'mw-warn', role: 'alertdialog' },
        h('div', null, t('reader.linkConfirm')),
        h('div', { className: 'mw-meta', style: { wordBreak: 'break-all', margin: '4px 0' } }, confirmHref),
        h('div', { className: 'mw-actions' },
          h('button', { type: 'button', className: 'mw-btn', onClick: () => setConfirmHref(null) }, t('reader.cancel')),
          h('button', {
            type: 'button',
            className: 'mw-btn mw-btn-primary',
            onClick: () => {
              // Only after the real target was shown.
              window.open(confirmHref, '_blank', 'noopener,noreferrer')
              setConfirmHref(null)
            },
          }, t('reader.confirmOpen'))))
      : null)
}

function ReaderPane({ t, client, selection, onImages, imagesAllowed }) {
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState(null)
  const [confirmLink, setConfirmLink] = useState(null)
  const frameRef = useRef(null)

  useEffect(() => {
    if (selection === null) { setDetail(null); return undefined }
    const controller = new AbortController()
    void (async () => {
      const response = await client.get({ accountId: selection.accountId, folder: selection.folder, uid: selection.uid }, controller.signal)
      if (controller.signal.aborted) return
      if (response.ok !== true) { setError(errorText(response.error?.code, response.error?.message)); return }
      setError(null)
      setDetail(response.value)
    })()
    return () => controller.abort()
  }, [client, selection])

  const srcDoc = useMemo(() => {
    if (detail === null || detail.html === null) return null
    const body = rewriteRemoteImages(detail.html, { assetPath: ASSET_ROUTE, allow: imagesAllowed === true })
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${detail.csp}"><base target="_blank"><style>html,body{margin:0;padding:12px;font:14px/1.55 system-ui,sans-serif;color:#1a1a1a;background:#fff}img{max-width:100%;height:auto}table{max-width:100%}</style></head><body>${body}</body></html>`
  }, [detail, imagesAllowed])

  if (selection === null) {
    return h('div', { className: 'mw-reader' }, h('div', { className: 'mw-empty' }, t('reader.noSelection')))
  }

  if (error !== null) return h('div', { className: 'mw-reader' }, h('div', { className: 'mw-error' }, error))
  if (detail === null) return h('div', { className: 'mw-reader' }, h('div', { className: 'mw-empty' }, t('loading')))

  return h('div', { className: 'mw-reader' },
    h('h1', { className: 'mw-title' }, detail.headers.subject || '(无主题)'),
    h('div', { className: 'mw-meta' },
      `${t('reader.from')}: ${detail.headers.from.name ? `${detail.headers.from.name} <${detail.headers.from.address}>` : detail.headers.from.address}`),
    h('div', { className: 'mw-meta' }, `${t('reader.date')}: ${formatDate(detail.headers.date)}`),

    detail.bodyAvailable === false
      ? h('div', { className: 'mw-empty' },
        h('div', { className: 'mw-title' }, t('reader.bodyUnavailable')),
        h('div', null, t('reader.bodyUnavailableHint')))
      : h('div', null,
        imagesAllowed !== true
          ? h('div', { className: 'mw-warn', style: { display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' } },
            h('span', null, t('reader.imagesHidden')),
            h('button', { type: 'button', className: 'mw-btn', onClick: onImages }, t('reader.showImages')))
          : null,
        h('iframe', {
          ref: frameRef,
          className: 'mw-frame',
          title: detail.headers.subject || 'mail',
          sandbox: 'allow-popups allow-popups-to-escape-sandbox',
          srcDoc,
        })),

    h(MailLinks, { t, links: detail.links }),

    detail.attachments.length > 0
      ? h('div', null,
        h('div', { className: 'mw-section' }, t('reader.attachments')),
        detail.attachments.map((attachment, index) => h('div', { key: `${attachment.filename}-${index}`, className: 'mw-listitem' },
          h('span', null, attachment.filename),
          h('span', { className: 'mw-meta' }, `${Math.max(1, Math.round((attachment.size ?? 0) / 1024))} KB`))),
        h('div', { className: 'mw-dim', style: { fontSize: 11 } }, t('reader.attachmentHint')))
      : null)
}

function GateDialog({ t, preview, onCancel, onConfirm, onOverride }) {
  const [busy, setBusy] = useState(false)

  return h('div', { className: 'mw-dialog-backdrop', role: 'presentation' },
    h('div', { className: 'mw-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mw-gate-title' },
      h('h2', { id: 'mw-gate-title' }, t('gate.title')),
      h('p', { className: 'mw-meta' }, t('gate.intro')),

      h('div', { className: 'mw-section' }, t('gate.fields')),
      h('ul', { style: { margin: '0 0 8px 18px', padding: 0 } },
        preview.gate.fields.map((field) => h('li', { key: field }, field === 'subject' ? t('gate.fieldSubject') : t('gate.fieldBody')))),

      h('div', { className: 'mw-section' }, t('gate.model')),
      h('div', null, `${preview.route.provider} / ${preview.route.model}`),

      h('div', { className: 'mw-section' }, t('gate.hits')),
      h('div', null, preview.gate.state === 'held'
        ? `${t('gate.stateHeld')}: ${preview.gate.hits.join('、')}`
        : (preview.gate.reason === null ? t('gate.defaultSelected') : t(`gate.reason${reasonKey(preview.gate.reason)}`))),

      h('div', { className: 'mw-warn' }, t('gate.warning')),
      h('div', { className: 'mw-warn' }, t('gate.chainNote')),

      h('div', { className: 'mw-actions', style: { justifyContent: 'flex-end' } },
        h('button', { type: 'button', className: 'mw-btn', onClick: onCancel, disabled: busy }, t('gate.cancel')),
        h('button', {
          type: 'button',
          className: 'mw-btn mw-btn-primary',
          disabled: busy,
          onClick: async () => {
            setBusy(true)
            try { await onConfirm() } finally { setBusy(false) }
          },
        }, t('gate.confirm')),
        preview.gate.state !== 'cleared'
          ? h('button', {
            type: 'button',
            className: 'mw-btn',
            disabled: busy,
            // The only path that lets a held mail through, and it says so.
            title: t('gate.overrideNote'),
            onClick: async () => {
              setBusy(true)
              try { await onOverride() } finally { setBusy(false) }
            },
          }, t('gate.override'))
          : null)))
}

function reasonKey(reason) {
  const map = {
    'body-unavailable': 'BodyUnavailable',
    'rules-disabled': 'RulesDisabled',
    'no-keywords': 'NoKeywords',
    'no-scope': 'NoScope',
    'check-failed': 'CheckFailed',
  }
  return map[reason] ?? 'Held'
}

function AnalysisPane({ t, client, selection, onTodoAdded }) {
  const [analysis, setAnalysis] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { setAnalysis(null); setError(null) }, [selection])

  /**
   * Send for analysis.
   *
   * `overridden` is the only way a held mail proceeds, and the Host records it
   * as an override rather than as a normal run.
   */
  const submitAnalysis = async ({ overridden }) => {
    setBusy(true)
    const response = await client.analyse({
      accountId: selection.accountId,
      folder: selection.folder,
      uid: selection.uid,
      selected: true,
      acknowledged: true,
      overridden: overridden === true,
      // No `force`: the Host serves a cached result when one exists, so
      // reopening a mail does not spend quota.
      force: false,
    })
    setBusy(false)
    if (response.ok !== true) {
      setError(errorText(response.error?.code, response.error?.message))
      setAnalysis(null)
      return
    }
    setAnalysis({ result: response.value })
    if (typeof onTodoAdded === 'function') onTodoAdded()
  }

  if (selection === null) {
    return h('div', { className: 'mw-side' }, h('div', { className: 'mw-empty' }, t('analysis.title')))
  }

  return h('div', { className: 'mw-side' },
    h('div', { className: 'mw-section' }, t('analysis.title')),
    error !== null ? h('div', { className: 'mw-error' }, error) : null,
    h('div', { className: 'mw-actions' },
      h('button', {
        type: 'button',
        className: 'mw-btn mw-btn-primary',
        disabled: busy,
        onClick: async () => {
          setBusy(true); setError(null)
          const preview = await client.preview({ accountId: selection.accountId, folder: selection.folder, uid: selection.uid })
          setBusy(false)
          if (preview.ok !== true) { setError(errorText(preview.error?.code, preview.error?.message)); return }
          setAnalysis({ pending: preview.value })
        },
      }, analysis === null ? t('analysis.analyse') : t('analysis.reanalyse'))),

    analysis !== null && analysis.pending !== undefined
      ? h(GateDialog, {
        t,
        preview: analysis.pending,
        onCancel: () => setAnalysis(null),
        onConfirm: () => submitAnalysis({ overridden: false }),
        onOverride: () => submitAnalysis({ overridden: true }),
      })
      : null,

    analysis !== null && analysis.result !== undefined
      ? h('div', null,
        h('div', { className: 'mw-dim', style: { fontSize: 11 } }, t('analysis.modelNote')),
        analysis.result.truncated ? h('div', { className: 'mw-warn' }, t('analysis.truncated')) : null,
        h('div', { className: 'mw-section' }, t('analysis.summary')),
        h('div', null, analysis.result.summary || h('span', { className: 'mw-dim' }, '—')),
        h('div', { className: 'mw-section' }, t('analysis.replyHint')),
        h('div', null, analysis.result.replyHint || h('span', { className: 'mw-dim' }, '—')),
        h('div', { className: 'mw-section' }, t('analysis.todos')),
        analysis.result.todos.length === 0
          ? h('div', { className: 'mw-dim' }, '—')
          : analysis.result.todos.map((todo, index) => h('div', { key: index, className: 'mw-listitem' },
            h('span', null, todo),
            h('button', {
              type: 'button', className: 'mw-btn',
              onClick: async () => {
                await client.createTodo({ text: todo, origin: 'ai', mailId: { accountId: selection.accountId, folder: selection.folder, uid: selection.uid } })
                if (typeof onTodoAdded === 'function') onTodoAdded()
              },
            }, t('todos.add')))),
        h('div', { className: 'mw-section' }, t('analysis.questions')),
        analysis.result.questions.length === 0
          ? h('div', { className: 'mw-dim' }, '—')
          : analysis.result.questions.map((question, index) => h('div', { key: index }, `• ${question}`)))
      : null)
}

function TodoPane({ t, client, refreshKey, onChanged }) {
  const [todos, setTodos] = useState([])
  const [text, setText] = useState('')
  const [due, setDue] = useState('')

  const load = useCallback(async (signal) => {
    const response = await client.todos(signal)
    if (response.ok === true) setTodos(response.value.todos)
  }, [client])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load, refreshKey])

  return h('div', null,
    h('div', { className: 'mw-section' }, t('todos.title')),
    todos.length === 0 ? h('div', { className: 'mw-dim' }, t('todos.empty')) : null,
    todos.map((todo) => h('div', { key: todo.id, className: 'mw-listitem' },
      h('input', {
        type: 'checkbox',
        checked: todo.done,
        'aria-label': todo.text,
        onChange: async (event) => {
          await client.patchTodo(todo.id, { done: event.target.checked })
          await load()
          if (typeof onChanged === 'function') onChanged()
        },
      }),
      h('span', { style: { textDecoration: todo.done ? 'line-through' : 'none', flex: 1 } }, todo.text),
      todo.dueIso !== null
        ? h('span', { className: todo.overdue ? 'mw-meta mw-overdue' : 'mw-meta' },
          todo.overdue ? t('todos.overdue') : `${t('todos.due')} ${formatDate(todo.dueIso)}`)
        : null,
      h('span', { className: 'mw-tag' }, todo.origin === 'manual' ? t('todos.manual') : t('todos.fromAi')))),
    h('div', { className: 'mw-actions', style: { marginTop: 8 } },
      h('input', {
        className: 'mw-input', value: text, placeholder: t('todos.placeholder'),
        onChange: (event) => setText(event.target.value), style: { flex: '1 1 120px' },
      }),
      h('input', {
        className: 'mw-input', value: due, placeholder: t('todos.duePlaceholder'),
        onChange: (event) => setDue(event.target.value), style: { width: 110 },
      }),
      h('button', {
        type: 'button', className: 'mw-btn', disabled: text.trim() === '',
        onClick: async () => {
          await client.createTodo({ text: text.trim(), origin: 'manual', ...(due.trim() === '' ? {} : { duePhrase: due.trim() }) })
          setText(''); setDue('')
          await load()
          if (typeof onChanged === 'function') onChanged()
        },
      }, t('todos.add'))))
}

function AccountRow({ t, client, account, onDeleted, onChanged }) {
  const [confirming, setConfirming] = useState(false)

  return h('div', { className: 'mw-listitem', style: { flexWrap: 'wrap' } },
    h('span', { style: { flex: '1 1 120px', minWidth: 0 } },
      h('div', { style: { fontWeight: 600 } }, account.label),
      h('div', { className: 'mw-meta' }, `${account.address} · ${account.imapHost}:${account.imapPort}`)),
    account.riskyTrust === true
      ? h('span', { className: 'mw-tag mw-overdue', title: t('account.riskHint') }, t('account.risky'))
      : null,
    account.pinnedCertificateFingerprint !== null && account.pinnedCertificateFingerprint !== undefined
      ? h('span', { className: 'mw-tag', title: account.pinnedCertificateFingerprint }, t('account.pinned'))
      : null,
    account.enabled === false ? h('span', { className: 'mw-tag' }, t('account.disabled')) : null,
    h('button', {
      type: 'button',
      className: 'mw-btn',
      onClick: async () => {
        await client.disableAccount(account.id, account.enabled !== false)
        if (typeof onChanged === 'function') onChanged()
      },
    }, account.enabled === false ? t('account.enable') : t('account.disable')),
    h('button', { type: 'button', className: 'mw-btn', onClick: () => setConfirming(true) }, t('account.remove')),

    confirming === true
      ? h('div', { className: 'mw-warn', role: 'alertdialog', style: { flexBasis: '100%' } },
        h('div', null, t('account.removeConfirm')),
        h('div', { className: 'mw-meta', style: { margin: '4px 0' } }, account.label),
        h('div', { className: 'mw-actions' },
          h('button', { type: 'button', className: 'mw-btn', onClick: () => setConfirming(false) }, t('reader.cancel')),
          h('button', {
            type: 'button',
            className: 'mw-btn mw-btn-primary',
            onClick: async () => {
              await client.deleteAccount(account.id)
              setConfirming(false)
              if (typeof onDeleted === 'function') onDeleted()
            },
          }, t('account.removeConfirmAction'))))
      : null)
}

function AccountList({ t, client, accounts, onChanged }) {
  if (accounts.length === 0) return null

  return h('div', null,
    h('div', { className: 'mw-section' }, t('account.list')),
    accounts.map((account) => h(AccountRow, {
      key: account.id,
      t,
      client,
      account,
      onDeleted: onChanged,
      onChanged,
    })))
}

function AccountPane({ t, client, onSaved }) {
  // The form survives leaving the panel, and survives a page reload: a user who
  // cannot get past the connection check should not have to retype everything.
  // The password is deliberately NOT part of this — it never leaves the Host.
  const [form, setForm] = useState(() => ({ ...DRAFT_DEFAULTS, ...draftStore.read() }))
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [steps, setSteps] = useState(null)
  const [privacy, setPrivacy] = useState({ enabled: false, keywords: [], matchScope: null })
  const [keyword, setKeyword] = useState('')
  // Advanced and privacy sections start collapsed: a first-time user needs four
  // fields, not a server configuration surface.
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showPrivacy, setShowPrivacy] = useState(false)
  const [saving, setSaving] = useState(false)

  /** Save, or check the connection — the same payload either way. */
  const save = async ({ advanced }) => {
    setError(null)
    setSaving(true)
    try {
      if (advanced === true) {
        // Testing happens before the account exists, so the typed password travels
        // with the request instead of being read from the credential store.
        const response = await client.diagnose({ ...form, id: 'draft' }, password)
        if (response.ok !== true) { setError(errorText(response.error?.code, response.error?.message)); return }
        setSteps(response.value.steps)
        setShowAdvanced(true)
        return
      }

      const response = await client.saveAccount(form, password)
      if (response.ok !== true) { setError(errorText(response.error?.code, response.error?.message)); return }
      setPassword('')
      // The saved account is now the source of truth; a leftover draft would
      // silently prefill the next one.
      draftStore.clear()
      if (typeof onSaved === 'function') onSaved(response.value.account)
    } catch (cause) {
      // A handler that throws must still re-enable the form and say something.
      setError(errorText('internal', String(cause?.message ?? cause ?? '')))
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    void (async () => {
      const response = await client.privacy()
      if (response.ok === true) setPrivacy(response.value.rules)
    })()
  }, [client])

  const update = (field) => (event) => setForm((current) => {
    const next = { ...current, [field]: event.target.value }
    // Remembered on every keystroke: the point is to survive a failed save, a
    // closed panel, and a page reload.
    draftStore.write(next)
    return next
  })

  /**
   * Exchange (on-premises) template.
   *
   * Only hostnames and ports are pre-filled: this deliberately does not offer to
   * discover anything, because on-prem Autodiscover wants Windows integrated
   * authentication that Node's fetch cannot do (see the analysis document).
   */
  const applyExchangeTemplate = () => setForm((current) => {
    const domain = current.address.includes('@') ? current.address.split('@')[1] : ''
    const next = {
      ...current,
      imapHost: current.imapHost === '' && domain !== '' ? `mail.${domain}` : current.imapHost,
      imapPort: 993,
      smtpHost: current.smtpHost === '' && domain !== '' ? `smtp.${domain}` : current.smtpHost,
      smtpPort: 587,
      usernameFormat: 'domain',
      security: 'system-ca',
    }
    draftStore.write(next)
    return next
  })

  return h('div', { className: 'mw-form-wrap' },
    h('h2', { className: 'mw-card-head' }, t('account.cardTitle')),
    h('p', { className: 'mw-card-sub' }, t('account.cardSub')),
    error !== null ? h('div', { className: 'mw-error', style: { margin: '0 0 12px' } }, error) : null,

    // What a user actually knows about their mailbox: the address, the server,
    // the username and the password. Everything else is a default or an advanced
    // knob, and the Host fills in every default this form omits.
    h('section', { className: 'mw-group' },
      h('div', { className: 'mw-group-title' }, t('account.groupBasic')),
      h('div', { className: 'mw-form' },
        field(t, 'account.address', h('input', {
          className: 'mw-input', type: 'email', value: form.address, placeholder: 'someone@corp.example',
          autoComplete: 'username',
          onChange: update('address'),
        })),
        field(t, 'account.protocol', h('div', { className: 'mw-static' }, t('account.protocolImap'))),
        field(t, 'account.imapHost', h('input', {
          className: 'mw-input', value: form.imapHost, placeholder: 'mail.corp.example',
          onChange: update('imapHost'),
        })),
        field(t, 'account.username', h('input', {
          className: 'mw-input', value: form.username, placeholder: 'CORP\\someone',
          autoComplete: 'username', onChange: update('username'),
        })),
        field(t, 'account.password', h('input', {
          className: 'mw-input', type: 'password', value: password, autoComplete: 'current-password',
          onChange: (event) => setPassword(event.target.value),
        }))) ),

    h('div', { className: 'mw-actions', style: { margin: '4px 0 14px' } },
      h('button', {
        type: 'button', className: 'mw-btn mw-btn-primary', disabled: saving,
        onClick: () => save({ advanced: false }),
      }, saving ? t('account.saving') : t('account.save')),
      h('button', { type: 'button', className: 'mw-btn', onClick: applyExchangeTemplate }, t('account.templateExchange'))),

    h('section', { className: 'mw-group' },
      h('button', {
        type: 'button', className: 'mw-disclosure', 'aria-expanded': showAdvanced ? 'true' : 'false',
        onClick: () => setShowAdvanced((value) => !value),
      },
        h('span', { className: 'mw-disclosure-caret', 'aria-hidden': 'true' }, showAdvanced ? '▾' : '▸'),
        t('account.advanced')),
      showAdvanced
        ? h('div', { className: 'mw-form', style: { marginTop: 10 } },
          field(t, 'account.label', h('input', { className: 'mw-input', value: form.label, placeholder: t('account.labelPlaceholder'), onChange: update('label') })),
          field(t, 'account.imapPort', h('input', { className: 'mw-input', type: 'number', value: form.imapPort, onChange: update('imapPort') })),
          field(t, 'account.smtpHost', h('input', { className: 'mw-input', value: form.smtpHost, placeholder: t('account.smtpHostPlaceholder'), onChange: update('smtpHost') })),
          field(t, 'account.smtpPort', h('input', { className: 'mw-input', type: 'number', value: form.smtpPort, onChange: update('smtpPort') })),
          field(t, 'account.usernameFormat', h('select', { className: 'mw-input', value: form.usernameFormat, onChange: update('usernameFormat') },
            h('option', { value: 'domain' }, t('account.usernameDomain')),
            h('option', { value: 'upn' }, t('account.usernameUpn')))),
          field(t, 'account.security', h('select', { className: 'mw-input', value: form.security, onChange: update('security') },
            h('option', { value: 'system-ca' }, t('account.securitySystem')),
            h('option', { value: 'pinned' }, t('account.securityPinned')),
            h('option', { value: 'insecure' }, t('account.securityInsecure')))),
          form.security === 'pinned'
            ? field(t, 'account.pinned', h('textarea', {
              className: 'mw-input mw-span-all', rows: 4, value: form.pinnedCertificate, onChange: update('pinnedCertificate'),
            }))
            : null,
          field(t, 'account.syncRange', h('input', { className: 'mw-input', type: 'number', value: form.syncRangeDays, onChange: update('syncRangeDays') })),
          h('label', { className: 'mw-check mw-span-all' },
            h('input', {
              type: 'checkbox', checked: form.aiEnabled,
              onChange: (event) => setForm((current) => {
                const next = { ...current, aiEnabled: event.target.checked }
                draftStore.write(next)
                return next
              }),
            }),
            t('account.ai')))
        : null,
      h('div', { className: 'mw-note' }, t('account.passwordNote'))),

    h('div', { className: 'mw-actions' },
      h('button', {
        type: 'button', className: 'mw-btn', disabled: saving,
        onClick: () => save({ advanced: true }),
      }, saving ? t('account.testing') : t('account.test'))),

    steps !== null
      ? h('section', { className: 'mw-group' },
        h('div', { className: 'mw-group-title' }, t('diagnose.title')),
        steps.map((step) => h('div', { key: step.id, className: `mw-step mw-step-${step.status}` },
          h('span', { className: 'mw-step-name' }, t(`diagnose.${step.id}`)),
          h('span', null, step.status === 'pass' ? t('diagnose.pass') : step.status === 'fail' ? t('diagnose.fail') : t('diagnose.skipped')),
          step.message !== null ? h('span', { className: 'mw-dim' }, step.message) : null,
          Array.isArray(step.remedies) ? h('span', { className: 'mw-dim' }, step.remedies.join('；')) : null)))
      : null,

    h('section', { className: 'mw-group' },
      h('button', {
        type: 'button', className: 'mw-disclosure', 'aria-expanded': showPrivacy ? 'true' : 'false',
        onClick: () => setShowPrivacy((value) => !value),
      },
        h('span', { className: 'mw-disclosure-caret', 'aria-hidden': 'true' }, showPrivacy ? '▾' : '▸'),
        t('privacy.title')),
      showPrivacy
        ? h('div', null,
          h('label', { className: 'mw-check', style: { marginTop: 10 } },
            h('input', {
              type: 'checkbox', checked: privacy.enabled,
              onChange: (event) => setPrivacy((current) => ({ ...current, enabled: event.target.checked })),
            }),
            t('privacy.enabled')),
          h('div', { className: 'mw-note' }, t('privacy.offNote')),
          h('div', { className: 'mw-form', style: { marginTop: 10 } },
            field(t, 'privacy.scope', h('select', {
              className: 'mw-input',
              value: privacy.matchScope ?? '',
              onChange: (event) => setPrivacy((current) => ({ ...current, matchScope: event.target.value === '' ? null : event.target.value })),
            },
              h('option', { value: '' }, t('privacy.scopeNone')),
              h('option', { value: 'subject' }, t('privacy.scopeSubject')),
              h('option', { value: 'body' }, t('privacy.scopeBody')),
              h('option', { value: 'both' }, t('privacy.scopeBoth'))))),

          privacy.keywords.length > 0
            ? h('div', { className: 'mw-chips' },
              privacy.keywords.map((word) => h('span', { key: word, className: 'mw-chip' },
                word,
                h('button', {
                  type: 'button', className: 'mw-chip-x', 'aria-label': `${t('privacy.remove')} ${word}`,
                  onClick: () => setPrivacy((current) => ({ ...current, keywords: current.keywords.filter((entry) => entry !== word) })),
                }, '×'))))
            : null,

          h('div', { className: 'mw-actions' },
            h('input', {
              className: 'mw-input', value: keyword, placeholder: t('privacy.keywordPlaceholder'),
              onChange: (event) => setKeyword(event.target.value),
              onKeyDown: (event) => {
                if (event.key !== 'Enter' || keyword.trim() === '') return
                setPrivacy((current) => ({ ...current, keywords: [...new Set([...current.keywords, keyword.trim()])] }))
                setKeyword('')
              },
            }),
            h('button', {
              type: 'button', className: 'mw-btn', disabled: keyword.trim() === '',
              onClick: () => {
                setPrivacy((current) => ({ ...current, keywords: [...new Set([...current.keywords, keyword.trim()])] }))
                setKeyword('')
              },
            }, t('privacy.add')),
            h('button', {
              type: 'button', className: 'mw-btn',
              onClick: async () => {
                const response = await client.savePrivacy(privacy)
                if (response.ok !== true) setError(errorText(response.error?.code, response.error?.message))
                else if (typeof onSaved === 'function') onSaved(null)
              },
            }, t('privacy.save'))))
        : null))
}

/**
 * One labelled form row.
 *
 * The key is the full locale key, not a field name: an implicit `account.`
 * prefix is how `account.usernameFormat` and `account.scope` shipped as raw
 * keys — the prefix hid them from the "every key exists" check.
 */
function field(t, key, control) {
  return h('label', { className: 'mw-field' },
    h('span', { className: 'mw-field-label' }, t(key)),
    control)
}

function App({ ctx, t, connection }) {
  const client = useClient(connection, t)
  const [accounts, setAccounts] = useState([])
  const [selection, setSelection] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [badge, setBadge] = useState({ total: 0 })
  const [privacyOpen, setPrivacyOpen] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState(null)
  const [showAccountForm, setShowAccountForm] = useState(false)
  // Remote images are a per-mail decision: opening one mail must not silently
  // lift the block for the next.
  const [imagesAllowed, setImagesAllowed] = useState(false)

  const activeAccount = accounts[0]

  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      const response = await client.accounts(controller.signal)
      if (response.ok === true) setAccounts(response.value.accounts)
    })()
    return () => controller.abort()
  }, [client, refreshKey])

  useEffect(() => {
    if (activeAccount === undefined) return undefined
    const controller = new AbortController()
    let timer
    const tick = async () => {
      const response = await client.badge({ accountId: activeAccount.id }, controller.signal)
      if (response.ok === true) {
        setBadge(response.value)
        // The sidebar icon is a separate registration; publish through the store
        // so the badge is visible without opening the panel.
        badgeStore.set(response.value)
      }
      timer = setTimeout(tick, 15000)
    }
    void tick()
    return () => { controller.abort(); if (timer !== undefined) clearTimeout(timer) }
  }, [client, activeAccount, refreshKey])

  const sync = useCallback(async () => {
    if (activeAccount === undefined) return
    setSyncing(true)
    setSyncError(null)
    const started = await client.sync(activeAccount.id)
    if (started.ok !== true) {
      setSyncing(false)
      setSyncError(errorText(started.error?.code, started.error?.message))
      return
    }
    let last = null
    for (let i = 0; i < 240; i += 1) {
      const state = await client.syncStatus(activeAccount.id)
      if (state.ok === true) {
        last = state.value
        if (state.value.state === 'idle') break
      }
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
    setSyncing(false)
    // A failed sync used to look exactly like "nothing happened": the run
    // recorded its reason only in memory. Show it.
    if (last !== null && typeof last.error === 'string' && last.error !== '') setSyncError(last.error)
    setRefreshKey((value) => value + 1)
  }, [client, activeAccount])

  if (accounts.length === 0) {
    // The prototype's empty state is a centred prompt, not a wall of form
    // fields: the account form only appears once the user asks for it.
    return h('div', { className: 'mw-root' },
      h('div', { className: 'mw-bar' }, h('strong', null, t('title'))),
      h('div', { className: 'mw-body', style: { display: 'block', overflow: 'auto' } },
        showAccountForm === false
          ? h('div', { className: 'mw-reader' },
            h('div', { className: 'mw-empty' },
              h('div', { className: 'mw-title' }, t('emptyTitle')),
              h('div', null, t('emptyBody')),
              h('div', { className: 'mw-actions', style: { justifyContent: 'center', marginTop: 14 } },
                h('button', {
                  type: 'button',
                  className: 'mw-btn mw-btn-primary',
                  onClick: () => setShowAccountForm(true),
                }, t('emptyAccountAction')))))
          : h('div', { className: 'mw-reader' },
            h('div', { className: 'mw-actions', style: { marginBottom: 8 } },
              h('button', { type: 'button', className: 'mw-btn', onClick: () => setShowAccountForm(false) }, t('reader.cancel'))),
            h(AccountPane, { t, client, onSaved: () => setRefreshKey((value) => value + 1) }))))
  }
  return h('div', { className: 'mw-root' },
    h('div', { className: 'mw-bar' },
      h('strong', null, activeAccount.label),
      h('button', { type: 'button', className: 'mw-btn', disabled: syncing, onClick: sync },
        syncing ? t('list.syncing') : t('list.sync')),
      h('button', {
        type: 'button', className: 'mw-btn',
        onClick: () => setPrivacyOpen((value) => !value),
      }, t('privacy.title')),
      h('span', { className: 'mw-meta' },
        `${t('badge.unread')} ${badge.unread ?? 0} · ${t('badge.todos')} ${badge.openTodos ?? 0}`)),

    syncError !== null
      ? h('div', { className: 'mw-error', style: { margin: '6px 12px 0' } },
        `${t('list.syncFailed')}: ${syncError}`)
      : null,

    h('div', { className: 'mw-body mw-with-side' },
      h(ListPane, {
        t, client, accountId: activeAccount.id, selected: selection,
        refreshKey,
        onSelect: (mail) => {
          setImagesAllowed(false)
          setSelection({ accountId: activeAccount.id, folder: mail.folder, uid: mail.uid })
        },
      }),
      h(ReaderPane, {
        t,
        client,
        selection,
        imagesAllowed,
        onImages: () => setImagesAllowed(true),
      }),
      h('div', null,
        privacyOpen ? h('div', null,
          h(AccountList, { t, client, accounts, onChanged: () => setRefreshKey((value) => value + 1) }),
          h(AccountPane, { t, client, onSaved: () => setRefreshKey((value) => value + 1) })) : null,
        h(AnalysisPane, { t, client, selection, onTodoAdded: () => setRefreshKey((value) => value + 1) }),
        h(TodoPane, { t, client, refreshKey, onChanged: () => setRefreshKey((value) => value + 1) }))))
}

const inject = ['slots', 'locale', 'connection'];

function apply(ctx) {
  // The locale service takes a namespace plus dictionaries, and hands back a
  // bound lookup. delete-session does exactly this; `ctx.locale.t` does not
  // exist and renders every key literally.
  const locale = ctx.get('locale')
  if (locale !== undefined && typeof locale.register === 'function') {
    ctx.effect(() => locale.register(LOCALE_NS, { zh: ZH_DICT, en: EN_DICT }), 'mail workbench locale')
  }
  const t = locale !== undefined && typeof locale.bind === 'function'
    ? locale.bind(LOCALE_NS)
    : (key, params) => applyParams(ZH_DICT[key] ?? EN_DICT[key] ?? key, params)

  ctx.effect(() => {
    const style = document.createElement('style')
    style.setAttribute('data-mail-workbench', '')
    style.textContent = CSS
    document.head.appendChild(style)
    return () => style.remove()
  })

  const connection = ctx.get('connection')
  if (connection === undefined) return undefined

  const disposers = []

  disposers.push(ctx.slots.register(
    { name: 'main', key: PANEL_ID, locale: 'mail-workbench' },
    () => h(App, { ctx, t, connection }),
  ))

  disposers.push(ctx.slots.register(
    { name: 'sidebar.panellist', id: PANEL_ID, order: 20, locale: 'mail-workbench', label: () => t('panel') },
    (props) => h(PanelIcon, props),
  ))

  ctx.effect(() => () => {
    for (const dispose of disposers) dispose()
  })

  return undefined
}

		exports.apply = apply;
		exports.inject = inject;
		// Exported for the contract tests: these are the pure decisions the
		// module makes, and they are the only part testable without a browser.
		exports.visibleRange = visibleRange;
		exports.isExternalHref = isExternalHref;
		exports.rewriteRemoteImages = rewriteRemoteImages;
		exports.nextIndex = nextIndex;
		exports.dictionaries = { zh: ZH_DICT, en: EN_DICT };
		exports.readEnvelope = readEnvelope;
		return module.exports;
	}
});