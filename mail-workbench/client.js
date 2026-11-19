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
  "gate.bodyEmpty": "这封邮件没有可分析的文字，可能是纯图片邮件。分析不会送出，也不会调用模型。",
  "gate.bodyEmptyAttach": "这封邮件正文没有文字，内容可能在附件里。本插件不下载附件，所以无法分析，也不会调用模型。",
  "reader.alwaysShow": "总是显示",
  "reader.autoOn": "已设为自动显示远程图片",
  "reader.autoOff": "已关闭自动显示图片",
  "privacy.autoImages": "自动显示远程图片",
  "privacy.autoImagesHint": "开启后打开邮件就会加载其中的远程图片，发件方可据此得知你已阅读。关闭后每封邮件需手动点“显示图片”。",
  "model.button": "AI 模型",
  "model.title": "AI 分析模型",
  "model.intro": "选择分析邮件时使用的模型与推理等级。不设置时，跟随 DSH 的默认模型。",
  "model.current": "当前生效",
  "model.none": "未配置",
  "model.sourceSaved": "已自定义",
  "model.sourceDefault": "跟随默认",
  "model.provider": "服务商",
  "model.model": "模型",
  "model.modelPlaceholder": "选择或输入模型 ID",
  "model.typeHint": "该服务商没有返回模型列表，可直接输入模型 ID。",
  "model.effort": "推理等级",
  "model.effortDefault": "默认",
  "model.noEfforts": "该模型没有可选的推理等级。",
  "model.save": "保存",
  "model.saved": "已保存分析模型",
  "model.cleared": "已恢复为跟随 DSH 默认模型",
  "model.useDefault": "恢复默认",
  "model.scopeNote": "只影响本插件的邮件分析，不会改动 DSH 的默认模型。",
  "nav.close": "关闭",
  "nav.accounts": "账号",
  "nav.manageAccounts": "管理账号…",
  "nav.inbox": "收件箱",
  "nav.todos": "待办",
  "reader.noSubject": "（无主题）",
  "reader.retry": "重试",
  "reader.back": "返回列表",
  "reader.loadFailed": "邮件加载失败",
  "reader.aiPanel": "AI 面板",
  "reader.imagesFailed": "{count} 张图片加载失败",
  "reader.imagesLoading": "正在加载图片…",
  "reader.imagesPrivateHint": "这些图片在内网地址上。如确认可信，在插件配置里设置 allowPrivateImages: true 后重启",
  "reader.viewHtml": "排版视图",
  "reader.viewText": "纯文本",
  "filter.title": "筛选",
  "filter.important": "仅重要",
  "filter.clear": "清除筛选",
  "filter.clearAll": "清除全部筛选",
  "todos.noDue": "无截止时间",
  "todos.openSource": "点击查看来源邮件",
  "todos.addedToast": "已添加待办",
  "todos.addTitle": "新增待办",
  "analysis.added": "已添加",
  "analysis.at": "分析于 {time}",
  "analysis.noItems": "分析完成，没有可摘要的内容",
  "analysis.none": "尚未分析。分析前会先让你确认要发送什么。",
  "analysis.questionsCount": "{count} 个待答问题",
  "analysis.todosCount": "{count} 条待办",
  "analysis.collapse": "收起",
  "analysis.expand": "展开",
  "analysis.panel": "AI 分析面板",
  "analysis.done": "分析完成",
  "gate.cleared": "已通过",
  "account.templateApplied": "已按 Exchange 模板预填主机与端口",
  "account.saved": "账号已保存",
  "account.requiredHint": "请填写邮箱地址、邮件服务器、用户名和密码后继续。",
  "account.prev": "上一步",
  "account.next": "下一步",
  "account.step1": "邮箱与服务器",
  "account.step2": "连接检测",
  "account.step3": "同步与 AI",
  "account.toggledOn": "账号已启用",
  "account.toggledOff": "账号已停用",
  "account.deleted": "账号已删除",
  "account.manage": "账号管理",
  "account.add": "添加账号",
  "account.empty": "还没有账号。",
  "account.healthy": "已启用",
  "account.deleteTitle": "删除账号",
  "account.allDisabledTitle": "没有启用的账号",
  "account.allDisabledBody": "所有账号都已停用。启用一个账号后才会显示邮件。",
  "diagnose.allPass": "连接检测全部通过",
  "diagnose.someFail": "连接检测有未通过的项目",
  "diagnose.hint": "逐层检查域名、网络、证书、登录与收件箱。检测不会保存任何内容。",
  "diagnose.notRun": "尚未检测。点击下方按钮开始。",
  "privacy.keywordExists": "关键词已存在",
  "privacy.intro": "发送给模型之前，会先用这里的规则检查邮件。命中或无法检查的邮件默认不会被选中。",
  "sync.failed": "同步失败：{message}",
  "sync.done": "同步完成",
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
  "gate.bodyEmpty": "This mail has no text to analyse; it may be image-only. Nothing is sent and no model is called.",
  "gate.bodyEmptyAttach": "This mail has no body text; its content may be in an attachment. Attachments are never downloaded, so it cannot be analysed and no model is called.",
  "reader.alwaysShow": "Always show",
  "reader.autoOn": "Remote images now load automatically",
  "reader.autoOff": "Remote images no longer load automatically",
  "privacy.autoImages": "Load remote images automatically",
  "privacy.autoImagesHint": "When on, opening a mail loads its remote images, which tells the sender you read it. When off, press \"Show images\" per mail.",
  "model.button": "AI model",
  "model.title": "Analysis model",
  "model.intro": "Choose the model and reasoning effort used to analyse mail. Left unset, the DSH default model is used.",
  "model.current": "In effect",
  "model.none": "Not configured",
  "model.sourceSaved": "Custom",
  "model.sourceDefault": "Follows default",
  "model.provider": "Provider",
  "model.model": "Model",
  "model.modelPlaceholder": "Pick or type a model id",
  "model.typeHint": "This provider returned no model list; type a model id.",
  "model.effort": "Reasoning effort",
  "model.effortDefault": "Default",
  "model.noEfforts": "This model offers no reasoning efforts.",
  "model.save": "Save",
  "model.saved": "Analysis model saved",
  "model.cleared": "Following the DSH default model again",
  "model.useDefault": "Use default",
  "model.scopeNote": "Affects mail analysis in this plugin only; the DSH default model is not changed.",
  "nav.close": "Close",
  "nav.accounts": "Accounts",
  "nav.manageAccounts": "Manage accounts…",
  "nav.inbox": "Inbox",
  "nav.todos": "Actions",
  "reader.noSubject": "(no subject)",
  "reader.retry": "Retry",
  "reader.back": "Back to list",
  "reader.loadFailed": "The mail could not be loaded",
  "reader.aiPanel": "AI panel",
  "reader.imagesFailed": "{count} images could not be loaded",
  "reader.imagesLoading": "Loading images…",
  "reader.imagesPrivateHint": "These images are on a private address. If you trust them, set allowPrivateImages: true in the plugin config and restart",
  "reader.viewHtml": "Formatted",
  "reader.viewText": "Plain text",
  "filter.title": "Filter",
  "filter.important": "Important only",
  "filter.clear": "Clear filters",
  "filter.clearAll": "Clear all filters",
  "todos.noDue": "No due date",
  "todos.openSource": "Click to open the source mail",
  "todos.addedToast": "Action added",
  "todos.addTitle": "Add an action",
  "analysis.added": "Added",
  "analysis.at": "Analysed {time}",
  "analysis.noItems": "Analysis finished with nothing to summarise",
  "analysis.none": "Not analysed yet. You confirm what is sent before anything leaves.",
  "analysis.questionsCount": "{count} open questions",
  "analysis.todosCount": "{count} actions",
  "analysis.collapse": "Collapse",
  "analysis.expand": "Expand",
  "analysis.panel": "AI analysis panel",
  "analysis.done": "Analysis finished",
  "gate.cleared": "Cleared",
  "account.templateApplied": "Host and ports filled from the Exchange template",
  "account.saved": "Account saved",
  "account.requiredHint": "Fill in the address, mail server, username and password to continue.",
  "account.prev": "Back",
  "account.next": "Next",
  "account.step1": "Mailbox",
  "account.step2": "Connection check",
  "account.step3": "Sync and AI",
  "account.toggledOn": "Account enabled",
  "account.toggledOff": "Account disabled",
  "account.deleted": "Account deleted",
  "account.manage": "Accounts",
  "account.add": "Add account",
  "account.empty": "No accounts yet.",
  "account.healthy": "Enabled",
  "account.deleteTitle": "Delete account",
  "account.allDisabledTitle": "No enabled account",
  "account.allDisabledBody": "Every account is disabled. Enable one to see its mail.",
  "diagnose.allPass": "Every connection check passed",
  "diagnose.someFail": "Some connection checks did not pass",
  "diagnose.hint": "Checks name resolution, network, certificate, sign-in and the inbox in turn. Nothing is saved.",
  "diagnose.notRun": "Not run yet. Use the button below.",
  "privacy.keywordExists": "That keyword already exists",
  "privacy.intro": "Mail is checked against these rules before it is sent to the model. Matching or unchecked mail is never pre-selected.",
  "sync.failed": "Sync failed: {message}",
  "sync.done": "Sync finished",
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
 * Remote images.
 *
 * The sandboxed frame has an opaque origin and no credentials, and its CSP
 * allows only `data:` images, so it can never load the Host's proxy route
 * itself (the previous design pointed `<img src>` at `/api/mail-workbench.asset`,
 * which the frame could neither reach nor was allowed to). Instead the panel
 * fetches each image over the RPC channel (`asset.fetch`, which applies the SSRF
 * checks) and substitutes the result as a `data:` URL.
 */
const MAX_REMOTE_IMAGES = 40
const IMG_SRC = /(<img\b[^>]*?\bsrc\s*=\s*")([^"]*)(")/giu

/** The sanitizer escapes attribute values; the URL to fetch is the unescaped one. */
function decodeAttr(value) {
  const table = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", '#38': '&' }
  return String(value).replace(/&(amp|lt|gt|quot|#39|#x27|#38);/giu, (whole, name) => table[name.toLowerCase()] ?? whole)
}

function isRemoteSource(value) {
  const lower = value.trim().toLowerCase()
  return lower.startsWith('http://') || lower.startsWith('https://')
}

/** Distinct remote image URLs in a sanitized body. */
function collectRemoteImages(html) {
  if (typeof html !== 'string' || html === '') return []
  const found = new Set()
  for (const match of html.matchAll(IMG_SRC)) {
    const value = decodeAttr(match[2]).trim()
    if (isRemoteSource(value)) found.add(value)
  }
  return [...found]
}

/** A `data:` URL for a proxy result, or null if it is not a plain base64 image. */
function toDataUrl(result) {
  const type = result?.contentType
  const content = result?.content
  if (typeof type !== 'string' || !/^image\/[a-z0-9.+-]+$/iu.test(type)) return null
  if (typeof content !== 'string' || content === '' || !/^[a-z0-9+/]+={0,2}$/iu.test(content)) return null
  return `data:${type.toLowerCase()};base64,${content}`
}

/**
 * Prepare remote `src` values for the frame.
 *
 * Without `allow`, or without a resolved image, the `src` is emptied so nothing
 * is requested and the URL does not linger in the document. `srcset` is
 * dropped: it could name a second URL. Inline `data:` and `cid:` sources are
 * left alone.
 */
function rewriteRemoteImages(html, { allow = false, resolved = {} } = {}) {
  if (typeof html !== 'string' || html === '') return html

  return html
    .replace(/\s+srcset\s*=\s*"[^"]*"/giu, '')
    .replace(IMG_SRC, (whole, open, source, close) => {
      const value = decodeAttr(source).trim()
      if (!isRemoteSource(value)) return whole
      const inlined = allow === true && Object.hasOwn(resolved, value) ? resolved[value] : null
      return `${open}${typeof inlined === 'string' ? inlined : ''}${close}`
    })
}


/**
 * Styles. Only real theme tokens are referenced (see the Theme inspect provider);
 * everything the prototype needs beyond them (tertiary text, hover wash) is
 * derived with color-mix on `.mw-root` instead of inventing token names.
 */
const CSS = `
.mw-root{--mw-bg:var(--dsw-alias-bg-base);--mw-l1:var(--dsw-alias-bg-layer-1);--mw-l2:var(--dsw-alias-bg-layer-2);--mw-ov:var(--dsw-alias-bg-overlay);--mw-b1:var(--dsw-alias-border-l1);--mw-b2:var(--dsw-alias-border-l2);--mw-brand:var(--dsw-alias-brand-primary);--mw-text:var(--dsw-alias-label-primary);--mw-text2:var(--dsw-alias-label-secondary);--mw-text3:color-mix(in srgb,var(--dsw-alias-label-secondary) 70%,var(--dsw-alias-bg-base));--mw-hover:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);--mw-err:var(--dsw-alias-state-error-primary);--mw-warn:var(--dsw-alias-state-warn-primary);--mw-ok:var(--dsw-alias-state-success-primary);position:relative;display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;font-size:13px;line-height:1.5;color:var(--mw-text);background:var(--mw-bg)}
.mw-root *{box-sizing:border-box}
:where(.mw-root) button{font:inherit;color:inherit}
.mw-root svg{flex:none}
.mw-spin{animation:mw-rot .9s linear infinite}
@keyframes mw-rot{to{transform:rotate(360deg)}}
@keyframes mw-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@keyframes mw-pulse{0%,100%{opacity:.55}50%{opacity:1}}

/* buttons */
.mw-btn{height:32px;padding:0 12px;border-radius:8px;border:1px solid var(--mw-b2);background:var(--mw-l1);color:var(--mw-text);display:inline-flex;align-items:center;justify-content:center;gap:6px;font-size:12.5px;font-weight:500;white-space:nowrap;cursor:pointer}
.mw-btn:hover:not(:disabled){background:var(--mw-l2)}
.mw-btn:disabled{opacity:.5;cursor:default}
.mw-btn:focus-visible,.mw-icon-btn:focus-visible,.mw-menu-item:focus-visible,.mw-seg-tab:focus-visible{outline:2px solid var(--mw-brand);outline-offset:1px}
.mw-btn-primary{background:var(--mw-brand);border-color:var(--mw-brand);color:var(--dsw-alias-bg-layer-1)}
.mw-btn-primary:hover:not(:disabled){background:var(--mw-brand);filter:brightness(1.08)}
.mw-btn-soft{border-color:color-mix(in srgb,var(--mw-brand) 35%,var(--mw-b1));background:color-mix(in srgb,var(--mw-brand) 11%,var(--mw-bg));color:var(--mw-brand)}
.mw-btn-danger{background:var(--mw-err);border-color:var(--mw-err);color:var(--dsw-alias-bg-layer-1)}
.mw-btn-danger:hover:not(:disabled){background:var(--mw-err);filter:brightness(1.08)}
.mw-icon-btn.mw-btn-ghost-danger{color:var(--mw-err)}
.mw-btn-sm{height:27px;padding:0 9px;font-size:12px;border-radius:7px}
.mw-icon-btn{width:30px;height:30px;border:0;border-radius:8px;background:transparent;color:var(--mw-text2);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none}
.mw-icon-btn:hover{background:var(--mw-hover);color:var(--mw-text)}

/* tags */
.mw-tag{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:999px;font-size:11px;line-height:18px;font-weight:500;background:var(--mw-l2);color:var(--mw-text2);white-space:nowrap}
.mw-tag-urgent{background:color-mix(in srgb,var(--mw-err) 13%,transparent);color:var(--mw-err)}
.mw-tag-warn{background:color-mix(in srgb,var(--mw-warn) 15%,transparent);color:var(--mw-warn)}
.mw-tag-todo{background:color-mix(in srgb,var(--mw-brand) 14%,transparent);color:var(--mw-brand)}
.mw-tag-done{background:color-mix(in srgb,var(--mw-ok) 14%,transparent);color:var(--mw-ok)}
.mw-tag-pending{background:color-mix(in srgb,var(--mw-err) 10%,transparent);color:var(--mw-err);border:1px dashed color-mix(in srgb,var(--mw-err) 45%,transparent)}
.mw-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--mw-brand)}
.mw-dot-off{background:var(--dsw-alias-state-idle-primary)}

/* cards, segmented tabs, switch */
.mw-card{background:var(--mw-l1);border:1px solid var(--mw-b1);border-radius:12px}
.mw-seg{display:flex;gap:4px;padding:4px;border-radius:9px;background:var(--mw-l2)}
.mw-seg-tab{border:0;border-radius:7px;padding:5px 10px;background:transparent;color:var(--mw-text2);font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.mw-seg-tab.is-active{background:var(--mw-l1);color:var(--mw-text);box-shadow:0 1px 2px rgba(15,23,42,.1)}
.mw-switch{display:inline-flex;align-items:center;gap:8px;border:0;background:transparent;padding:0;cursor:pointer;color:var(--mw-text2);font-size:12.5px;text-align:left}
.mw-switch-track{width:34px;height:20px;border-radius:999px;background:var(--mw-b2);position:relative;flex:none;transition:background .15s}
.mw-switch-track::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-bg-layer-1);transition:transform .15s;box-shadow:0 1px 2px rgba(0,0,0,.25)}
.mw-switch[aria-checked="true"] .mw-switch-track{background:var(--mw-brand)}
.mw-switch[aria-checked="true"] .mw-switch-track::after{transform:translateX(14px)}

/* inputs */
.mw-input{width:100%;height:34px;padding:0 10px;border:1px solid var(--mw-b2);border-radius:8px;background:var(--mw-bg);color:var(--mw-text);font:inherit;outline:none;min-width:0}
textarea.mw-input{height:auto;padding:7px 10px;line-height:1.5;resize:vertical}
.mw-input:focus{border-color:var(--mw-brand)}
.mw-field{display:flex;flex-direction:column;gap:5px;margin-bottom:12px}
.mw-field>label,.mw-label{font-size:12px;font-weight:600;color:var(--mw-text2)}
.mw-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 12px}
.mw-hint{font-size:11.5px;color:var(--mw-text3);line-height:1.6}
.mw-search{display:flex;align-items:center;gap:6px;height:32px;padding:0 10px;border-radius:8px;border:1px solid var(--mw-b1);background:var(--mw-l1);color:var(--mw-text3);flex:1;max-width:340px;min-width:120px}
.mw-search input{border:0;background:transparent;outline:none;width:100%;font:inherit;font-size:12.5px;color:var(--mw-text)}
.mw-search:focus-within{border-color:var(--mw-brand)}

/* top bar */
.mw-topbar{flex:none;min-height:52px;padding:8px 14px;display:flex;align-items:center;gap:10px;background:var(--mw-l1);border-bottom:1px solid var(--mw-b1);flex-wrap:wrap}
.mw-brand{font-size:15px;font-weight:650;flex:none}
.mw-spacer{margin-left:auto;display:flex;gap:8px;align-items:center}
.mw-switcher{position:relative}
.mw-menu{position:absolute;top:calc(100% + 6px);left:0;z-index:50;min-width:280px;max-width:360px;background:var(--mw-ov);border:1px solid var(--mw-b2);border-radius:12px;box-shadow:0 18px 48px rgba(15,23,42,.18);padding:6px}
.mw-menu-right{left:auto;right:0;min-width:200px}
.mw-menu-item{display:flex;align-items:center;gap:9px;width:100%;border:0;border-radius:8px;background:transparent;padding:8px 9px;text-align:left;cursor:pointer;color:var(--mw-text)}
.mw-menu-item:hover:not(:disabled){background:var(--mw-hover)}
.mw-menu-item:disabled{opacity:.5;cursor:default}
.mw-menu-main{flex:1;min-width:0;display:flex;flex-direction:column}
.mw-menu-title{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mw-menu-sub{font-size:11px;color:var(--mw-text3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mw-menu-sep{border-top:1px solid var(--mw-b1);margin:4px 0}

/* body: list + pane */
.mw-body{flex:1;min-height:0;display:flex;position:relative}
.mw-list{width:340px;flex:none;min-height:0;display:flex;flex-direction:column;border-right:1px solid var(--mw-b1);background:var(--mw-bg)}
.mw-compact .mw-list{width:290px}
.mw-list-head{flex:none;padding:8px 10px;display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--mw-b1)}
.mw-list-scroll{flex:1;min-height:0;overflow:auto;outline:none}
.mw-list-scroll:focus-visible{box-shadow:inset 0 0 0 2px var(--mw-brand)}
.mw-mail{height:96px;padding:10px 14px;border-bottom:1px solid var(--mw-b1);background:var(--mw-l1);cursor:pointer;display:flex;flex-direction:column;gap:3px;overflow:hidden}
.mw-mail:hover{background:var(--mw-l2)}
.mw-mail.is-active{background:color-mix(in srgb,var(--mw-brand) 8%,var(--mw-l1));box-shadow:inset 3px 0 0 var(--mw-brand)}
.mw-mail.is-focus{outline:2px solid var(--mw-brand);outline-offset:-2px}
.mw-mail-top{display:flex;align-items:center;gap:6px;min-width:0;height:18px}
.mw-mail-from{flex:1;min-width:0;display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;overflow:hidden;white-space:nowrap}
.mw-mail-from span{overflow:hidden;text-overflow:ellipsis}
.mw-mail-time{font-size:11px;color:var(--mw-text3);flex:none}
.mw-mail-subject{font-size:13px;line-height:20px;height:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mw-mail.is-unread .mw-mail-subject{font-weight:700}
.mw-mail-snippet{font-size:11.5px;line-height:16px;color:var(--mw-text2);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.mw-more{padding:12px;display:flex;justify-content:center}
.mw-pane{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--mw-l1)}
.mw-back{display:none;align-items:center;gap:6px;flex:none;padding:8px 14px;border:0;border-bottom:1px solid var(--mw-b1);background:var(--mw-l1);color:var(--mw-brand);font-weight:600;font-size:12.5px;cursor:pointer}
.mw-narrow .mw-list{width:100%;border-right:0}
.mw-narrow .mw-list.is-hidden,.mw-narrow .mw-pane.is-hidden{display:none}
.mw-narrow .mw-back{display:inline-flex}

/* empty / loading states */
.mw-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:32px 20px;text-align:center;color:var(--mw-text2)}
.mw-empty-icon{width:48px;height:48px;border-radius:14px;display:grid;place-items:center;background:var(--mw-l2);color:var(--mw-text3);margin-bottom:4px}
.mw-empty-title{font-size:15px;font-weight:600;color:var(--mw-text)}
.mw-empty p{margin:0;max-width:380px}
.mw-skel{border-radius:8px;background:var(--mw-l2);animation:mw-pulse 1.2s ease-in-out infinite}

/* reader */
.mw-reader{flex:1;min-height:0;overflow:auto;padding:18px 22px;display:flex;flex-direction:column;gap:14px}
.mw-reader-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:1px solid var(--mw-b1);padding-bottom:14px}
.mw-reader-title{margin:0;font-size:17px;line-height:1.35;word-break:break-word}
.mw-reader-meta{margin-top:6px;font-size:12px;color:var(--mw-text2);display:flex;flex-direction:column;gap:2px;word-break:break-all}
.mw-tags{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px}
.mw-bodycard{flex:1;min-height:360px;display:flex;flex-direction:column;border:1px solid var(--mw-b1);border-radius:12px;overflow:hidden;background:#fff}
.mw-frame{flex:1;width:100%;min-height:340px;border:0;background:#fff}
.mw-plain{margin:0;padding:16px 18px;white-space:pre-wrap;word-break:break-word;font:inherit;font-size:13.5px;line-height:1.75;background:var(--mw-l1);flex:1;overflow:auto}
.mw-banner{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:10px;background:color-mix(in srgb,var(--mw-warn) 9%,var(--mw-l1));border:1px solid color-mix(in srgb,var(--mw-warn) 30%,var(--mw-b1));font-size:12px;color:var(--mw-text2)}
.mw-banner span{flex:1;min-width:0}
.mw-section{border:1px solid var(--mw-b1);border-radius:12px;background:var(--mw-l1)}
.mw-section-head{display:flex;align-items:center;gap:8px;width:100%;padding:9px 12px;border:0;background:transparent;text-align:left;cursor:pointer;font-size:12.5px;font-weight:600;color:var(--mw-text)}
.mw-section-body{padding:0 12px 10px;display:flex;flex-direction:column;gap:6px;max-height:min(220px,30vh);overflow:auto}
.mw-pinned{flex:none;padding:10px 22px 0}
.mw-pinned:empty{display:none}
.mw-link-row{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:var(--mw-bg)}
.mw-link-text{flex:1;min-width:0}
.mw-link-text b{display:block;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mw-link-text i{display:block;font-style:normal;font-size:11px;color:var(--mw-text3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mw-chips{display:flex;flex-wrap:wrap;gap:6px}
.mw-chip{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:var(--mw-l2);border:1px solid var(--mw-b1);font-size:12px;max-width:100%}
.mw-chip-x{border:0;background:transparent;color:var(--mw-text2);cursor:pointer;line-height:1;padding:0 2px;border-radius:999px;display:inline-flex}
.mw-chip-x:hover{color:var(--mw-text)}

/* AI strip + drawer */
.mw-strip{border:1px solid color-mix(in srgb,var(--mw-brand) 28%,var(--mw-b1));border-radius:12px;background:color-mix(in srgb,var(--mw-brand) 5%,var(--mw-l1));padding:9px 12px;display:flex;flex-direction:column;gap:8px}
.mw-strip-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mw-strip-text{flex:1;min-width:160px;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mw-narrow .mw-strip-text,.mw-compact .mw-strip-text{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.mw-strip-detail{font-size:12.5px;color:var(--mw-text2);display:flex;flex-direction:column;gap:8px;border-top:1px dashed var(--mw-b1);padding-top:8px}
.mw-note{padding:8px 10px;border-radius:8px;background:color-mix(in srgb,var(--mw-brand) 9%,transparent);font-size:12px;color:var(--mw-text)}
.mw-meta{font-size:11px;color:var(--mw-text3)}
.mw-backdrop{position:absolute;inset:0;z-index:600;background:rgba(15,23,42,.35)}
.mw-drawer{position:absolute;top:0;right:0;bottom:0;z-index:601;width:360px;max-width:100%;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px;background:var(--mw-bg);border-left:1px solid var(--mw-b1);box-shadow:0 18px 48px rgba(15,23,42,.18)}
.mw-drawer-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.mw-drawer-card{padding:12px;display:flex;flex-direction:column;gap:8px}
.mw-drawer-card h4{margin:0;font-size:12.5px;display:flex;align-items:center;gap:6px}
.mw-drawer-card p{margin:0;font-size:12.5px;color:var(--mw-text2)}
.mw-drawer-card ul{margin:0;padding-left:18px;font-size:12.5px;display:flex;flex-direction:column;gap:4px}

/* todos */
.mw-todo{display:flex;align-items:flex-start;gap:8px;margin:8px 10px;padding:9px 10px;border-radius:10px;border:1px solid var(--mw-b1);background:var(--mw-l1)}
.mw-todo.is-click{cursor:pointer}
.mw-todo.is-click:hover{border-color:var(--mw-b2)}
.mw-todo input[type=checkbox]{margin-top:3px;accent-color:var(--mw-brand);cursor:pointer}
.mw-todo.is-done .mw-todo-text{text-decoration:line-through;color:var(--mw-text3)}
.mw-todo-text{font-weight:600;font-size:12.5px;word-break:break-word}
.mw-todo-meta{font-size:11px;color:var(--mw-text3);margin-top:2px;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.mw-todo-meta .is-overdue{color:var(--mw-err);font-weight:600}
.mw-todo-line{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:8px;border:1px solid var(--mw-b1);background:var(--mw-bg);font-size:12.5px}
.mw-todo-line span{flex:1;min-width:0;word-break:break-word}

/* overlay + modal + toast */
.mw-overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.48);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:20px}
.mw-modal{max-height:90vh;background:var(--mw-ov);border:1px solid var(--mw-b2);border-radius:14px;box-shadow:0 18px 48px rgba(15,23,42,.28);display:flex;flex-direction:column;overflow:hidden;color:var(--mw-text)}
.mw-modal-head{padding:12px 14px 12px 18px;border-bottom:1px solid var(--mw-b1);display:flex;align-items:center;justify-content:space-between;gap:10px}
.mw-modal-title{display:flex;align-items:center;gap:8px;min-width:0;font-weight:650;font-size:14px}
.mw-modal-body{flex:1;min-height:0;overflow:auto;padding:16px 18px}
.mw-modal-foot{padding:12px 18px;border-top:1px solid var(--mw-b1);display:flex;align-items:center;gap:8px;justify-content:flex-end;flex-wrap:wrap}
.mw-modal-foot .is-left{margin-right:auto}
.mw-steps{display:flex;gap:4px;margin-bottom:14px}
.mw-step{flex:1;text-align:center;font-size:11.5px;padding:5px 4px;border-radius:7px;background:var(--mw-l2);color:var(--mw-text3);font-weight:600}
.mw-step.is-active{background:color-mix(in srgb,var(--mw-brand) 14%,transparent);color:var(--mw-brand)}
.mw-step.is-done{color:var(--mw-ok)}
.mw-row{display:flex;align-items:center;gap:10px;padding:9px 12px;border:1px solid var(--mw-b1);border-radius:10px;margin-bottom:8px;background:var(--mw-l1);font-size:12.5px}
.mw-row-main{flex:1;min-width:0}
.mw-row-main b{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mw-row-main i{display:block;font-style:normal;font-size:11px;color:var(--mw-text3);overflow:hidden;text-overflow:ellipsis}
.mw-badge{font-size:11px;font-weight:700;padding:1px 8px;border-radius:999px;flex:none}
.mw-badge-ok{background:color-mix(in srgb,var(--mw-ok) 14%,transparent);color:var(--mw-ok)}
.mw-badge-fail{background:color-mix(in srgb,var(--mw-err) 14%,transparent);color:var(--mw-err)}
.mw-badge-skip{background:var(--mw-l2);color:var(--mw-text3)}
.mw-callout{display:flex;gap:8px;padding:9px 12px;border-radius:10px;font-size:12px;margin-top:10px;color:var(--mw-text2);background:var(--mw-l2)}
.mw-callout-warn{background:color-mix(in srgb,var(--mw-warn) 10%,transparent);color:var(--mw-text)}
.mw-callout-err{background:color-mix(in srgb,var(--mw-err) 9%,transparent);color:var(--mw-err)}
.mw-disclosure{display:flex;align-items:center;gap:6px;width:100%;padding:6px 0;border:0;background:transparent;color:var(--mw-text2);font-size:12px;font-weight:600;cursor:pointer;text-align:left}
.mw-disclosure:hover{color:var(--mw-text)}
.mw-toasts{position:fixed;top:56px;right:20px;z-index:2147483100;display:flex;flex-direction:column;gap:8px;pointer-events:none;max-width:min(380px,92vw)}
.mw-toast{pointer-events:auto;display:flex;align-items:flex-start;gap:9px;padding:10px 12px;border-radius:10px;background:var(--mw-text);color:var(--mw-bg);box-shadow:0 8px 24px rgba(15,23,42,.28);font-size:12.5px;font-weight:500;animation:mw-in .18s ease}
.mw-toast-icon{margin-top:1px}
.mw-toast-success .mw-toast-icon{color:var(--mw-ok)}
.mw-toast-error .mw-toast-icon{color:var(--mw-err)}
.mw-toast-warn .mw-toast-icon{color:var(--mw-warn)}
.mw-toast-text{flex:1;min-width:0;word-break:break-word}
.mw-toast button{border:0;background:transparent;color:inherit;opacity:.6;cursor:pointer;padding:0;display:inline-flex}
.mw-toast button:hover{opacity:1}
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
    modelGet: () => call('model.get'),
    modelModels: (provider) => call('model.models', { provider }),
    modelEfforts: (provider, model) => call('model.efforts', { provider, model }),
    modelPut: (choice) => call('model.put', choice),
    analysisGet: (params, signal) => call('analyze.get', params, signal),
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

/**
 * Reader preferences, kept in the browser. This is a display choice, not
 * account data, so it does not go through the Host.
 */
const PREF_KEY = 'mail-workbench.pref.v1'
const prefStore = {
  read() {
    try {
      const parsed = JSON.parse(window.localStorage?.getItem(PREF_KEY) ?? '{}')
      return { autoImages: parsed?.autoImages === true }
    } catch {
      return { autoImages: false }
    }
  },
  write(pref) {
    try {
      window.localStorage?.setItem(PREF_KEY, JSON.stringify({ autoImages: pref.autoImages === true }))
    } catch {
      // A full or disabled storage must not break the reader.
    }
  },
}

/* ------------------------------------------------------------------------ */
/* Icons                                                                    */
/* ------------------------------------------------------------------------ */

const ICONS = {
  mail: 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z|M3.5 7.5 12 13l8.5-5.5',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M20 20l-3.5-3.5',
  sync: 'M20 11a8 8 0 0 0-14.5-4.2L4 9|M4 4v5h5|M4 13a8 8 0 0 0 14.5 4.2L20 15|M20 20v-5h-5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 20c0-4 3.6-6 8-6s8 2 8 6',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  close: 'M6 6l12 12|M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  alert: 'M12 4l9 16H3z|M12 10v4|M12 17.5v.01',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 11v5|M12 8v.01',
  ok: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M8 12.5l3 3 5-6',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z|M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
  todo: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z|M8.5 12l2.5 2.5 4.5-5',
  lock: 'M6 11h12v9H6z|M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  plus: 'M12 5v14|M5 12h14',
  trash: 'M4 7h16|M9 7V4h6v3|M6 7l1 13h10l1-13',
  external: 'M14 4h6v6|M20 4l-9 9|M18 14v5H5V6h5',
  back: 'M19 12H5|M11 6l-6 6 6 6',
  image: 'M4 5h16v14H4z|M4 16l5-5 4 4 3-3 4 4|M9 9.5v.01',
  shield: 'M12 3l8 3v6c0 4.5-3.4 7.7-8 9-4.6-1.3-8-4.5-8-9V6z|M9 12l2.2 2.2L15.5 10',
  clip: 'M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.3 3.3 0 0 1 4.7 4.7L9.2 17.2a1.7 1.7 0 0 1-2.4-2.4L14.5 7',
  inbox: 'M4 13l2.5-8h11L20 13|M4 13v6h16v-6|M4 13h4.5a3.5 3.5 0 0 0 7 0H20',
  question: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7|M12 17v.01',
  filter: 'M4 5h16l-6 7v6l-4 2v-8z',
}

function Icon({ name, size = 16, className }) {
  const paths = (ICONS[name] ?? '').split('|')
  return h('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', className,
  }, paths.map((d, index) => h('path', { key: index, d })))
}

function Spinner({ size = 14 }) {
  return h(Icon, { name: 'sync', size, className: 'mw-spin' })
}

/* ------------------------------------------------------------------------ */
/* Small shared pieces: toast, modal, dropdown, switch                      */
/* ------------------------------------------------------------------------ */

let toastSeq = 0
/** Open modals, innermost last: Escape must close only the top one. */
const modalStack = []

function ToastHost({ toasts, onClose, t }) {
  if (toasts.length === 0) return null
  return h('div', { className: 'mw-toasts', role: 'status', 'aria-live': 'polite' },
    toasts.map((toast) => h('div', { key: toast.id, className: `mw-toast mw-toast-${toast.kind}` },
      h('span', { className: 'mw-toast-icon' },
        h(Icon, { name: toast.kind === 'success' ? 'ok' : toast.kind === 'info' ? 'info' : 'alert', size: 16 })),
      h('span', { className: 'mw-toast-text' }, toast.text),
      h('button', { type: 'button', 'aria-label': t('nav.close'), onClick: () => onClose(toast.id) }, h(Icon, { name: 'close', size: 14 })))))
}

function Modal({ t, title, icon, onClose, width = 520, footer, children }) {
  useEffect(() => {
    const token = {}
    modalStack.push(token)
    const onKey = (event) => {
      if (event.key === 'Escape' && modalStack[modalStack.length - 1] === token) {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const index = modalStack.indexOf(token)
      if (index !== -1) modalStack.splice(index, 1)
    }
  }, [onClose])

  return h('div', {
    className: 'mw-overlay', role: 'presentation',
    onMouseDown: (event) => { if (event.target === event.currentTarget) onClose() },
  },
    h('div', { className: 'mw-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, style: { width: `min(${width}px, 96vw)` } },
      h('div', { className: 'mw-modal-head' },
        h('div', { className: 'mw-modal-title' }, icon ? h(Icon, { name: icon, size: 17 }) : null, h('span', null, title)),
        h('button', { type: 'button', className: 'mw-icon-btn', 'aria-label': t('nav.close'), onClick: onClose }, h(Icon, { name: 'close' }))),
      h('div', { className: 'mw-modal-body' }, children),
      footer ? h('div', { className: 'mw-modal-foot' }, footer) : null))
}

/** A yes/no confirmation. Destructive ones say so with a red confirm button. */
function ConfirmModal({ t, title, icon = 'alert', danger = false, confirmLabel, busy = false, onConfirm, onCancel, children }) {
  return h(Modal, {
    t, title, icon, onClose: onCancel, width: 460,
    footer: [
      h('button', { key: 'cancel', type: 'button', className: 'mw-btn', onClick: onCancel, disabled: busy }, t('reader.cancel')),
      h('button', {
        key: 'ok', type: 'button', className: `mw-btn ${danger ? 'mw-btn-danger' : 'mw-btn-primary'}`,
        onClick: onConfirm, disabled: busy,
      }, busy ? h(Spinner) : null, confirmLabel),
    ],
  }, children)
}

/** Closes a dropdown on an outside press or Escape. */
function useDismiss(open, onClose) {
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const down = (event) => { if (ref.current !== null && !ref.current.contains(event.target)) onClose() }
    const key = (event) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [open, onClose])
  return ref
}

function Switch({ checked, onChange, children }) {
  return h('button', { type: 'button', role: 'switch', 'aria-checked': checked ? 'true' : 'false', className: 'mw-switch', onClick: () => onChange(!checked) },
    h('span', { className: 'mw-switch-track' }),
    h('span', null, children))
}

function Field({ label, children, hint }) {
  return h('div', { className: 'mw-field' },
    h('label', null, label),
    children,
    hint ? h('div', { className: 'mw-hint' }, hint) : null)
}

function Empty({ icon, title, children, action }) {
  return h('div', { className: 'mw-empty' },
    h('div', { className: 'mw-empty-icon' }, h(Icon, { name: icon, size: 22 })),
    h('div', { className: 'mw-empty-title' }, title),
    children ? h('p', null, children) : null,
    action ?? null)
}

function formatShort(value) {
  if (typeof value !== 'string') return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()
  return sameDay
    ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' })
}

function formatDate(value) {
  if (typeof value !== 'string') return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function senderOf(from) {
  if (from === null || from === undefined) return ''
  return from.name ? `${from.name} <${from.address}>` : (from.address ?? '')
}

function addressList(list) {
  if (!Array.isArray(list)) return ''
  return list.map((entry) => (typeof entry === 'string' ? entry : (entry?.name ? `${entry.name} <${entry.address}>` : (entry?.address ?? '')))).filter(Boolean).join(', ')
}

/* ------------------------------------------------------------------------ */
/* Top bar                                                                  */
/* ------------------------------------------------------------------------ */

function AccountSwitcher({ t, accounts, activeId, onPick, onManage }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const ref = useDismiss(open, close)
  const active = accounts.find((account) => account.id === activeId)

  return h('div', { className: 'mw-switcher', ref },
    h('button', { type: 'button', className: 'mw-btn', 'aria-haspopup': 'menu', 'aria-expanded': open ? 'true' : 'false', onClick: () => setOpen((value) => !value) },
      h('span', { className: 'mw-dot' }),
      h('span', { style: { maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' } }, active?.label ?? t('nav.accounts')),
      h(Icon, { name: 'down', size: 14 })),
    open
      ? h('div', { className: 'mw-menu', role: 'menu' },
        accounts.map((account) => h('button', {
          key: account.id, type: 'button', role: 'menuitem', className: 'mw-menu-item', disabled: account.enabled === false,
          onClick: () => { onPick(account.id); close() },
        },
          h('span', { className: `mw-dot ${account.enabled === false ? 'mw-dot-off' : ''}` }),
          h('span', { className: 'mw-menu-main' },
            h('span', { className: 'mw-menu-title' }, account.label),
            h('span', { className: 'mw-menu-sub' }, `${account.address} · ${account.imapHost}`)),
          account.enabled === false
            ? h('span', { className: 'mw-tag' }, t('account.disabled'))
            : (account.id === activeId ? h(Icon, { name: 'check', size: 14 }) : null))),
        h('div', { className: 'mw-menu-sep' }),
        h('button', { type: 'button', role: 'menuitem', className: 'mw-menu-item', onClick: () => { close(); onManage() } },
          h(Icon, { name: 'user', size: 15 }), h('span', null, t('nav.manageAccounts'))))
      : null)
}

/* ------------------------------------------------------------------------ */
/* Mail list                                                                */
/* ------------------------------------------------------------------------ */

const ROW_HEIGHT = 96

function MailRow({ mail, selected, focused, onSelect, t }) {
  const unread = !mail.seen
  return h('div', {
    role: 'option',
    'aria-selected': selected ? 'true' : 'false',
    className: `mw-mail${selected ? ' is-active' : ''}${unread ? ' is-unread' : ''}${focused ? ' is-focus' : ''}`,
    onClick: () => onSelect(mail),
  },
    h('div', { className: 'mw-mail-top' },
      h('div', { className: 'mw-mail-from' },
        unread ? h('span', { className: 'mw-dot', 'aria-label': t('list.unread') }) : null,
        h('span', null, mail.fromName || mail.fromAddress)),
      mail.importance === 'high' ? h('span', { className: 'mw-tag mw-tag-urgent' }, t('list.important')) : null,
      mail.hasAttachments ? h('span', { title: t('list.attachment'), style: { color: 'var(--mw-text3)', display: 'inline-flex' } }, h(Icon, { name: 'clip', size: 13 })) : null,
      h('span', { className: 'mw-mail-time' }, formatShort(mail.date))),
    h('div', { className: 'mw-mail-subject' }, mail.subject || t('reader.noSubject')),
    h('div', { className: 'mw-mail-snippet' }, mail.snippet || ''))
}

function MailList({ t, client, accountId, selected, onSelect, search, unreadOnly, withAttachments, importantOnly, mailKey, onTotal, notify, onClear }) {
  const [mails, setMails] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [scrollTop, setScrollTop] = useState(0)
  const [cursor, setCursor] = useState(null)
  const [viewportHeight, setViewportHeight] = useState(520)
  const scrollRef = useRef(null)
  const offsetRef = useRef(0)
  const filtered = search.trim() !== '' || unreadOnly || withAttachments || importantOnly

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

  const windowed = visibleRange({ scrollTop, viewportHeight, rowHeight: ROW_HEIGHT, total: mails.length })

  const load = useCallback(async ({ append = false, signal } = {}) => {
    setLoading(true)
    const nextOffset = append ? offsetRef.current : 0
    const response = await client.list({
      accountId,
      limit: PAGE_SIZE,
      offset: nextOffset,
      ...(search.trim() === '' ? {} : { search: search.trim() }),
      ...(unreadOnly ? { unreadOnly: true } : {}),
      ...(withAttachments ? { hasAttachments: true } : {}),
      ...(importantOnly ? { importance: 'high' } : {}),
    }, signal)
    if (signal?.aborted) return

    if (response.ok !== true) {
      setLoading(false)
      setFailed(true)
      notify('error', errorText(response.error?.code, response.error?.message))
      return
    }
    setFailed(false)
    offsetRef.current = nextOffset + response.value.mails.length
    setMails((current) => (append ? [...current, ...response.value.mails] : response.value.mails))
    setTotal(response.value.total)
    setLoading(false)
    onTotal(response.value.total)
  }, [client, accountId, search, unreadOnly, withAttachments, importantOnly, notify, onTotal])

  useEffect(() => {
    const controller = new AbortController()
    offsetRef.current = 0
    setCursor(null)
    if (scrollRef.current !== null) scrollRef.current.scrollTop = 0
    setScrollTop(0)
    void load({ signal: controller.signal })
    return () => controller.abort()
  }, [load, mailKey])

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next = nextIndex({ current: cursor, delta: event.key === 'ArrowDown' ? 1 : -1, total: mails.length })
      if (next === null) return
      setCursor(next)
      const node = scrollRef.current
      if (node !== null) {
        const top = next * ROW_HEIGHT
        if (top < node.scrollTop) node.scrollTop = top
        else if (top + ROW_HEIGHT > node.scrollTop + node.clientHeight) node.scrollTop = top + ROW_HEIGHT - node.clientHeight
      }
      return
    }
    if (event.key === 'Enter' && cursor !== null && mails[cursor] !== undefined) {
      event.preventDefault()
      onSelect(mails[cursor])
      return
    }
    if (event.key === 'Escape') setCursor(null)
  }

  const showEmpty = mails.length === 0 && loading === false
  const showSkeleton = mails.length === 0 && loading === true

  return h('div', {
    ref: scrollRef, 'data-mw-scroller': '', className: 'mw-list-scroll', tabIndex: 0, role: 'listbox', 'aria-label': t('list.title'),
    onScroll: (event) => setScrollTop(event.currentTarget.scrollTop),
    onKeyDown,
  },
    showSkeleton
      ? [0, 1, 2, 3, 4].map((index) => h('div', { key: index, style: { padding: '12px 14px' } },
        h('div', { className: 'mw-skel', style: { height: 14, width: '40%', marginBottom: 8 } }),
        h('div', { className: 'mw-skel', style: { height: 12, width: '85%', marginBottom: 6 } }),
        h('div', { className: 'mw-skel', style: { height: 10, width: '65%' } })))
      : null,
    showEmpty
      ? h(Empty, {
        icon: failed ? 'alert' : (filtered ? 'search' : 'inbox'),
        title: failed ? t('error.generic') : (filtered ? t('list.noResults') : t('list.empty')),
        action: failed
          ? h('button', { type: 'button', className: 'mw-btn', onClick: () => load({}) }, t('reader.retry'))
          : (filtered ? h('button', { type: 'button', className: 'mw-btn', onClick: onClear }, t('filter.clear')) : null),
      }, failed || filtered ? null : t('list.emptyBody'))
      : null,
    // Virtualised: only the rows in and around the viewport are mounted, with
    // spacer blocks standing in for the rest.
    mails.length > 0 ? h('div', { style: { height: windowed.padTop } }) : null,
    mails.slice(windowed.start, windowed.end).map((mail, index) => h(MailRow, {
      key: `${mail.folder}:${mail.uid}`,
      mail,
      t,
      selected: selected !== null && selected.uid === mail.uid && selected.folder === mail.folder,
      focused: cursor === windowed.start + index,
      onSelect,
    })),
    mails.length > 0 ? h('div', { style: { height: windowed.padBottom } }) : null,
    offsetRef.current < total
      ? h('div', { className: 'mw-more' },
        h('button', { type: 'button', className: 'mw-btn', disabled: loading, onClick: () => load({ append: true }) },
          loading ? h(Spinner) : null, t('list.loadMore')))
      : null)
}

/* ------------------------------------------------------------------------ */
/* Todos                                                                    */
/* ------------------------------------------------------------------------ */

function TodoList({ t, client, todoKey, onChanged, onOpenMail, notify }) {
  const [todos, setTodos] = useState(null)

  const load = useCallback(async (signal) => {
    const response = await client.todos(signal)
    if (signal?.aborted) return
    if (response.ok === true) setTodos(response.value.todos)
    else { setTodos([]); notify('error', errorText(response.error?.code, response.error?.message)) }
  }, [client, notify])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load, todoKey])

  if (todos === null) return h('div', { className: 'mw-list-scroll' }, h('div', { className: 'mw-skel', style: { height: 52, margin: 10 } }))
  if (todos.length === 0) return h('div', { className: 'mw-list-scroll' }, h(Empty, { icon: 'todo', title: t('todos.empty') }))

  return h('div', { className: 'mw-list-scroll' },
    todos.map((todo) => {
      const clickable = todo.mailId !== null && todo.mailId !== undefined
      return h('div', {
        key: todo.id,
        className: `mw-todo${todo.done ? ' is-done' : ''}${clickable ? ' is-click' : ''}`,
        onClick: clickable ? () => onOpenMail(todo.mailId) : undefined,
      },
        h('input', {
          type: 'checkbox', checked: todo.done, 'aria-label': todo.text,
          onClick: (event) => event.stopPropagation(),
          onChange: async (event) => {
            const response = await client.patchTodo(todo.id, { done: event.target.checked })
            if (response.ok !== true) { notify('error', errorText(response.error?.code, response.error?.message)); return }
            await load()
            onChanged()
          },
        }),
        h('div', { style: { minWidth: 0, flex: 1 } },
          h('div', { className: 'mw-todo-text' }, todo.text),
          h('div', { className: 'mw-todo-meta' },
            todo.overdue
              ? h('span', { className: 'is-overdue' }, t('todos.overdue'))
              : h('span', null, todo.dueIso !== null ? `${t('todos.due')} ${formatDate(todo.dueIso)}` : t('todos.noDue')),
            h('span', { className: 'mw-tag' }, todo.origin === 'manual' ? t('todos.manual') : t('todos.fromAi')),
            clickable ? h('span', null, t('todos.openSource')) : null)))
    }))
}

function TodoModal({ t, client, onClose, onCreated, notify }) {
  const [text, setText] = useState('')
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (text.trim() === '' || busy) return
    setBusy(true)
    const response = await client.createTodo({ text: text.trim(), origin: 'manual', ...(due.trim() === '' ? {} : { duePhrase: due.trim() }) })
    setBusy(false)
    if (response.ok !== true) { notify('error', errorText(response.error?.code, response.error?.message)); return }
    notify('success', t('todos.addedToast'))
    onCreated()
    onClose()
  }

  return h(Modal, {
    t, title: t('todos.addTitle'), icon: 'todo', onClose, width: 440,
    footer: [
      h('button', { key: 'c', type: 'button', className: 'mw-btn', onClick: onClose }, t('reader.cancel')),
      h('button', { key: 's', type: 'button', className: 'mw-btn mw-btn-primary', disabled: text.trim() === '' || busy, onClick: submit }, busy ? h(Spinner) : null, t('todos.add')),
    ],
  },
    h(Field, { label: t('todos.placeholder') },
      h('input', {
        className: 'mw-input', value: text, autoFocus: true, maxLength: 500,
        onChange: (event) => setText(event.target.value),
        onKeyDown: (event) => { if (event.key === 'Enter') void submit() },
      })),
    h(Field, { label: t('todos.due'), hint: t('todos.duePlaceholder') },
      h('input', { className: 'mw-input', value: due, onChange: (event) => setDue(event.target.value) })))
}

/* ------------------------------------------------------------------------ */
/* Reader                                                                   */
/* ------------------------------------------------------------------------ */

function MailBody({ t, client, detail, imagesAllowed, onImages, onAlways, notify }) {
  const [resolved, setResolved] = useState({})
  const [loadingImages, setLoadingImages] = useState(false)
  const [view, setView] = useState('html')
  const remote = useMemo(() => collectRemoteImages(detail.html), [detail])

  useEffect(() => { setResolved({}) }, [detail])

  // Remote images are fetched by the Host proxy over the RPC channel and handed
  // back as `data:` sources. The sandboxed frame has no origin and no
  // credentials, so it cannot reach the proxy route itself, and its CSP lets
  // only `data:` images through.
  useEffect(() => {
    if (imagesAllowed !== true || remote.length === 0) return undefined
    let cancelled = false
    setLoadingImages(true)
    void (async () => {
      const found = {}
      const queue = remote.slice(0, MAX_REMOTE_IMAGES)
      let failed = 0
      let reason = ''
      const worker = async () => {
        while (queue.length > 0 && !cancelled) {
          const url = queue.shift()
          const response = await client.fetchAsset(url)
          if (response.ok === true && toDataUrl(response.value) !== null) {
            found[url] = toDataUrl(response.value)
          } else {
            found[url] = null
            failed += 1
            if (reason === '') reason = response.error?.message ?? ''
          }
        }
      }
      await Promise.all([worker(), worker(), worker(), worker()])
      if (cancelled) return
      setResolved(found)
      setLoadingImages(false)
      if (failed > 0) notify('warn', `${t('reader.imagesFailed', { count: failed })}${reason === '' ? '' : `：${reason}`}${/private|loopback|link-local/u.test(reason) ? `。${t('reader.imagesPrivateHint')}` : ''}`)
    })()
    return () => { cancelled = true }
  }, [imagesAllowed, remote, client])

  const srcDoc = useMemo(() => {
    if (detail.html === null || detail.html === undefined) return null
    const body = rewriteRemoteImages(detail.html, { allow: imagesAllowed === true, resolved })
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${detail.csp}"><base target="_blank"><style>html,body{margin:0;padding:14px;font:14px/1.6 system-ui,sans-serif;color:#1a1a1a;background:#fff;color-scheme:light;word-break:break-word}img{max-width:100%;height:auto}table{max-width:100%}</style></head><body>${body}</body></html>`
  }, [detail, imagesAllowed, resolved])

  const hasHtml = srcDoc !== null
  const blocked = hasHtml && remote.length > 0 && imagesAllowed !== true

  if (detail.bodyAvailable === false) {
    return h('div', { className: 'mw-bodycard', style: { background: 'var(--mw-l1)' } },
      h(Empty, { icon: 'alert', title: t('reader.bodyUnavailable') }, t('reader.bodyUnavailableHint')))
  }

  return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minHeight: 0 } },
    blocked
      ? h('div', { className: 'mw-banner' },
        h(Icon, { name: 'image', size: 16 }),
        h('span', null, t('reader.imagesHidden')),
        h('button', { type: 'button', className: 'mw-btn mw-btn-sm', onClick: onImages }, t('reader.showImages')),
        h('button', { type: 'button', className: 'mw-btn mw-btn-sm mw-btn-soft', onClick: onAlways }, t('reader.alwaysShow')))
      : null,
    imagesAllowed === true && loadingImages
      ? h('div', { className: 'mw-banner' }, h(Spinner), h('span', null, t('reader.imagesLoading')))
      : null,
    hasHtml
      ? h('div', { className: 'mw-seg', style: { alignSelf: 'flex-start' } },
        h('button', { type: 'button', className: `mw-seg-tab${view === 'html' ? ' is-active' : ''}`, onClick: () => setView('html') }, t('reader.viewHtml')),
        h('button', { type: 'button', className: `mw-seg-tab${view === 'text' ? ' is-active' : ''}`, onClick: () => setView('text') }, t('reader.viewText')))
      : null,
    h('div', { className: 'mw-bodycard' },
      hasHtml && view === 'html'
        ? h('iframe', {
          className: 'mw-frame',
          title: detail.headers.subject || 'mail',
          sandbox: 'allow-popups allow-popups-to-escape-sandbox',
          srcDoc,
        })
        : h('pre', { className: 'mw-plain' }, detail.text || '')))
}

function LinksSection({ t, links, onOpen }) {
  const [open, setOpen] = useState(false)
  const external = (Array.isArray(links) ? links : []).filter((link) => isExternalHref(link.href))
  if (external.length === 0) return null

  return h('div', { className: 'mw-section' },
    h('button', { type: 'button', className: 'mw-section-head', 'aria-expanded': open ? 'true' : 'false', onClick: () => setOpen((value) => !value) },
      h(Icon, { name: 'external', size: 15 }), h('span', { style: { flex: 1 } }, `${t('reader.links')} (${external.length})`), h(Icon, { name: open ? 'up' : 'down', size: 14 })),
    open
      ? h('div', { className: 'mw-section-body' },
        h('div', { className: 'mw-hint' }, t('reader.linkHint')),
        external.map((link) => h('div', { key: link.href, className: 'mw-link-row' },
          h('div', { className: 'mw-link-text' }, h('b', null, link.text || link.href), h('i', { title: link.href }, link.href)),
          h('button', { type: 'button', className: 'mw-btn mw-btn-sm', onClick: () => onOpen(link.href) }, t('reader.openLink')))))
      : null)
}

function AnalysisBlocks({ t, analysis, added, onAddTodo, compact = false }) {
  const none = h('span', { className: 'mw-meta' }, '—')
  return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
    analysis.truncated ? h('div', { className: 'mw-callout mw-callout-warn', style: { marginTop: 0 } }, h(Icon, { name: 'alert', size: 15 }), t('analysis.truncated')) : null,
    compact ? null : h('p', { style: { margin: 0 } }, analysis.summary || none),
    h('div', { className: 'mw-note' }, h('strong', null, `${t('analysis.replyHint')}：`), analysis.replyHint || none),
    analysis.questions.length > 0
      ? h('div', null,
        h('strong', { style: { fontSize: 12 } }, `${t('analysis.questions')} (${analysis.questions.length})`),
        h('ul', { style: { margin: '4px 0 0', paddingLeft: 18 } }, analysis.questions.map((question, index) => h('li', { key: index }, question))))
      : null,
    analysis.todos.length > 0
      ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
        h('strong', { style: { fontSize: 12 } }, `${t('analysis.todos')} (${analysis.todos.length})`),
        analysis.todos.map((todo, index) => h('div', { key: index, className: 'mw-todo-line' },
          h('span', null, todo),
          added.has(todo)
            ? h('span', { className: 'mw-tag mw-tag-done' }, h(Icon, { name: 'check', size: 12 }), t('analysis.added'))
            : h('button', { type: 'button', className: 'mw-btn mw-btn-sm', onClick: () => onAddTodo(todo) }, h(Icon, { name: 'plus', size: 13 }), t('todos.add')))))
      : null,
    h('div', { className: 'mw-meta' },
      `${analysis.model ?? ''} · ${t('analysis.at', { time: formatDate(analysis.analyzedAt) })}${analysis.cached ? ` · ${t('analysis.cached')}` : ''}`))
}

function AiStrip({ t, analysis, busy, expanded, onToggle, onAnalyse, added, onAddTodo }) {
  return h('div', { className: 'mw-strip' },
    h('div', { className: 'mw-strip-row' },
      h(Icon, { name: 'sparkle', size: 16 }),
      h('span', { className: 'mw-strip-text', title: analysis?.summary ?? '' }, analysis !== null ? (analysis.summary || t('analysis.noItems')) : t('analysis.none')),
      analysis !== null && analysis.questions.length > 0
        ? h('span', { className: 'mw-tag' }, h(Icon, { name: 'question', size: 12 }), t('analysis.questionsCount', { count: analysis.questions.length }))
        : null,
      analysis !== null && analysis.todos.length > 0
        ? h('span', { className: 'mw-tag mw-tag-todo' }, h(Icon, { name: 'todo', size: 12 }), t('analysis.todosCount', { count: analysis.todos.length }))
        : null,
      h('button', { type: 'button', className: 'mw-btn mw-btn-sm mw-btn-soft', disabled: busy, onClick: onAnalyse },
        busy ? h(Spinner, { size: 12 }) : null, analysis === null ? t('analysis.analyse') : t('analysis.reanalyse')),
      analysis !== null
        ? h('button', { type: 'button', className: 'mw-btn mw-btn-sm', 'aria-expanded': expanded ? 'true' : 'false', onClick: onToggle },
          expanded ? t('analysis.collapse') : t('analysis.expand'), h(Icon, { name: expanded ? 'up' : 'down', size: 12 }))
        : null),
    analysis !== null && expanded
      ? h('div', { className: 'mw-strip-detail' }, h(AnalysisBlocks, { t, analysis, added, onAddTodo, compact: true }))
      : null)
}

function AiDrawer({ t, analysis, busy, onClose, onAnalyse, added, onAddTodo }) {
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape' && modalStack.length === 0) onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return [
    h('div', { key: 'backdrop', className: 'mw-backdrop', onClick: onClose }),
    h('aside', { key: 'drawer', className: 'mw-drawer', 'aria-label': t('analysis.panel') },
      h('div', { className: 'mw-drawer-head' },
        h('strong', { style: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 } }, h(Icon, { name: 'sparkle', size: 16 }), t('analysis.panel')),
        h('button', { type: 'button', className: 'mw-icon-btn', 'aria-label': t('nav.close'), onClick: onClose }, h(Icon, { name: 'close' }))),
      h('div', { className: 'mw-card mw-drawer-card' },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
          h('h4', null, t('analysis.title')),
          h('button', { type: 'button', className: 'mw-btn mw-btn-sm', disabled: busy, onClick: onAnalyse },
            busy ? h(Spinner, { size: 12 }) : null, analysis === null ? t('analysis.analyse') : t('analysis.reanalyse'))),
        analysis === null
          ? h('p', null, t('analysis.none'))
          : [h('p', { key: 's' }, analysis.summary || '—'), h(AnalysisBlocks, { key: 'b', t, analysis, added, onAddTodo, compact: true })]),
      h('div', { className: 'mw-meta' }, t('analysis.modelNote'))),
  ]
}

function GateModal({ t, preview, onCancel, onConfirm, onOverride }) {
  const [busy, setBusy] = useState(false)
  const cleared = preview.gate.state === 'cleared'
  const held = preview.gate.state === 'held'
  const empty = preview.bodyEmpty === true

  const run = async (action) => {
    setBusy(true)
    try { await action() } finally { setBusy(false) }
  }

  return h(Modal, {
    t, title: t('gate.title'), icon: 'shield', onClose: busy ? () => {} : onCancel, width: 520,
    footer: [
      h('button', { key: 'c', type: 'button', className: 'mw-btn is-left', onClick: onCancel, disabled: busy }, t('gate.cancel')),
      cleared
        ? h('button', { key: 'ok', type: 'button', className: 'mw-btn mw-btn-primary', disabled: busy || empty, onClick: () => run(onConfirm) }, busy ? h(Spinner) : null, t('gate.confirm'))
        : h('button', { key: 'ov', type: 'button', className: 'mw-btn mw-btn-danger', disabled: busy || empty, title: t('gate.overrideNote'), onClick: () => run(onOverride) }, busy ? h(Spinner) : null, t('gate.override')),
    ],
  },
    h('p', { style: { margin: '0 0 12px', color: 'var(--mw-text2)' } }, t('gate.intro')),
    h('div', { className: 'mw-row' },
      h('span', { className: 'mw-row-main' }, h('b', null, preview.subject || t('reader.noSubject')), h('i', null, preview.fromAddress)),
      cleared ? h('span', { className: 'mw-badge mw-badge-ok' }, t('gate.cleared')) : h('span', { className: 'mw-badge mw-badge-fail' }, held ? t('gate.stateHeld') : t('gate.stateunchecked'))),
    h('div', { className: 'mw-row' },
      h('span', { className: 'mw-row-main' }, h('i', null, t('gate.fields')),
        h('span', { className: 'mw-chips', style: { marginTop: 4 } },
          preview.gate.fields.map((field) => h('span', { key: field, className: 'mw-chip' }, field === 'subject' ? t('gate.fieldSubject') : t('gate.fieldBody'))))),
      h('span', { className: 'mw-row-main', style: { textAlign: 'right', flex: '0 1 auto' } }, h('i', null, t('gate.model')), h('b', null, `${preview.route.provider} / ${preview.route.model}${preview.route.reasoningEffort ? ` · ${preview.route.reasoningEffort}` : ''}`))),
    empty
      ? h('div', { className: 'mw-callout mw-callout-err' }, h(Icon, { name: 'alert', size: 15 }),
        preview.attachmentCount > 0 ? t('gate.bodyEmptyAttach') : t('gate.bodyEmpty'))
      : null,
    !cleared
      ? h('div', { className: 'mw-callout mw-callout-err' }, h(Icon, { name: 'alert', size: 15 }),
        held
          ? `${t('gate.hits')}: ${preview.gate.hits.join('、')}`
          : t(`gate.reason${reasonKey(preview.gate.reason)}`))
      : null,
    h('div', { className: 'mw-callout mw-callout-warn' }, h(Icon, { name: 'info', size: 15 }), t('gate.warning')),
    h('div', { className: 'mw-callout' }, h(Icon, { name: 'info', size: 15 }), t('gate.chainNote')),
    !cleared ? h('div', { className: 'mw-hint', style: { marginTop: 8 } }, t('gate.overrideNote')) : null)
}

function reasonKey(reason) {
  const map = {
    'body-unavailable': 'BodyUnavailable',
    'rules-disabled': 'RulesDisabled',
    'no-keywords': 'NoKeywords',
    'no-scope': 'NoScope',
    'check-failed': 'CheckFailed',
  }
  return map[reason] ?? 'CheckFailed'
}

function ReaderPane({ t, client, selection, imagesAllowed, onImages, onAlways, onBack, onTodoAdded, notify }) {
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState(null)
  const [analysis, setAnalysis] = useState(null)
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState(true)
  const [drawer, setDrawer] = useState(false)
  const [pending, setPending] = useState(null)
  const [linkHref, setLinkHref] = useState(null)
  const [added, setAdded] = useState(() => new Set())
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setDetail(null)
    setError(null)
    void (async () => {
      const response = await client.get({ accountId: selection.accountId, folder: selection.folder, uid: selection.uid }, controller.signal)
      if (controller.signal.aborted) return
      if (response.ok !== true) { setError(errorText(response.error?.code, response.error?.message)); return }
      setDetail(response.value)
    })()
    // Showing an earlier result costs nothing and sends nothing.
    void (async () => {
      const response = await client.analysisGet({ accountId: selection.accountId, folder: selection.folder, uid: selection.uid }, controller.signal)
      if (controller.signal.aborted) return
      if (response.ok === true && response.value.analysis !== null) setAnalysis({ ...response.value.analysis, cached: true })
    })()
    return () => controller.abort()
  }, [client, selection, attempt])

  const startAnalysis = async () => {
    setBusy(true)
    const response = await client.preview({ accountId: selection.accountId, folder: selection.folder, uid: selection.uid })
    setBusy(false)
    if (response.ok !== true) { notify('error', errorText(response.error?.code, response.error?.message)); return }
    setPending(response.value)
  }

  /** `overridden` is the only way a held mail proceeds, and the Host records it as such. */
  const submitAnalysis = async ({ overridden }) => {
    setBusy(true)
    const response = await client.analyse({
      accountId: selection.accountId, folder: selection.folder, uid: selection.uid,
      selected: true, acknowledged: true, overridden: overridden === true,
      // Re-running from the button is a deliberate request for a fresh answer.
      force: analysis !== null,
    })
    setBusy(false)
    setPending(null)
    if (response.ok !== true) { notify('error', `${t('analysis.failed')}：${errorText(response.error?.code, response.error?.message)}`); return }
    setAnalysis(response.value)
    setExpanded(true)
    notify('success', t('analysis.done'))
  }

  const addTodo = async (text) => {
    const response = await client.createTodo({ text, origin: 'ai', mailId: { accountId: selection.accountId, folder: selection.folder, uid: selection.uid } })
    if (response.ok !== true) { notify('error', errorText(response.error?.code, response.error?.message)); return }
    setAdded((current) => new Set([...current, text]))
    notify('success', t('todos.addedToast'))
    onTodoAdded()
  }

  const backButton = h('button', { key: 'back', type: 'button', className: 'mw-back', onClick: onBack }, h(Icon, { name: 'back', size: 15 }), t('reader.back'))

  if (error !== null) {
    return [backButton, h(Empty, {
      key: 'e', icon: 'alert', title: t('reader.loadFailed'),
      action: h('button', { type: 'button', className: 'mw-btn', onClick: () => setAttempt((value) => value + 1) }, t('reader.retry')),
    }, error)]
  }
  if (detail === null) {
    return [backButton, h('div', { key: 'l', className: 'mw-reader' },
      h('div', { className: 'mw-skel', style: { height: 22, width: '60%' } }),
      h('div', { className: 'mw-skel', style: { height: 12, width: '40%' } }),
      h('div', { className: 'mw-skel', style: { height: 280 } }))]
  }

  const headers = detail.headers
  const cc = addressList(headers.cc)

  return [
    backButton,
    // Pinned above the scrolling area, so it stays put while the mail scrolls.
    h('div', { key: 'links', className: 'mw-pinned' }, h(LinksSection, { t, links: detail.links, onOpen: setLinkHref })),
    h('div', { key: 'r', className: 'mw-reader' },
      h('div', { className: 'mw-reader-head' },
        h('div', { style: { minWidth: 0 } },
          h('div', { className: 'mw-tags' },
            detail.seen ? null : h('span', { className: 'mw-tag mw-tag-todo' }, t('list.unread')),
            detail.importance === 'high' ? h('span', { className: 'mw-tag mw-tag-urgent' }, t('list.important')) : null,
            detail.attachments.length > 0 ? h('span', { className: 'mw-tag' }, h(Icon, { name: 'clip', size: 11 }), t('list.attachment')) : null),
          h('h2', { className: 'mw-reader-title' }, headers.subject || t('reader.noSubject')),
          h('div', { className: 'mw-reader-meta' },
            h('span', null, `${t('reader.from')}：${senderOf(headers.from)}`),
            addressList(headers.to) !== '' ? h('span', null, `${t('reader.to')}：${addressList(headers.to)}`) : null,
            cc !== '' ? h('span', null, `${t('reader.cc')}：${cc}`) : null,
            h('span', null, `${t('reader.date')}：${formatDate(headers.date)}`))),
        h('div', { style: { display: 'flex', gap: 6, flex: 'none' } },
          h('button', { type: 'button', className: 'mw-btn', onClick: () => setDrawer(true) }, h(Icon, { name: 'sparkle', size: 14 }), t('reader.aiPanel')))),

      h(AiStrip, { t, analysis, busy, expanded, onToggle: () => setExpanded((value) => !value), onAnalyse: startAnalysis, added, onAddTodo: addTodo }),

      h(MailBody, { t, client, detail, imagesAllowed, onImages, onAlways, notify }),

      detail.attachments.length > 0
        ? h('div', { className: 'mw-section' },
          h('div', { className: 'mw-section-head', style: { cursor: 'default' } }, h(Icon, { name: 'clip', size: 15 }), `${t('reader.attachments')} (${detail.attachments.length})`),
          h('div', { className: 'mw-section-body' },
            detail.attachments.map((attachment, index) => h('div', { key: `${attachment.filename}-${index}`, className: 'mw-link-row' },
              h('div', { className: 'mw-link-text' }, h('b', null, attachment.filename || '—'), h('i', null, `${Math.max(1, Math.round((attachment.size ?? 0) / 1024))} KB`)))),
            h('div', { className: 'mw-hint' }, t('reader.attachmentHint'))))
        : null),

    drawer ? h(AiDrawer, { key: 'd', t, analysis, busy, onClose: () => setDrawer(false), onAnalyse: startAnalysis, added, onAddTodo: addTodo }) : null,

    pending !== null
      ? h(GateModal, {
        key: 'g', t, preview: pending,
        onCancel: () => setPending(null),
        onConfirm: () => submitAnalysis({ overridden: false }),
        onOverride: () => submitAnalysis({ overridden: true }),
      })
      : null,

    linkHref !== null
      ? h(ConfirmModal, {
        key: 'l', t, title: t('reader.linkConfirm'), icon: 'external', confirmLabel: t('reader.confirmOpen'),
        onCancel: () => setLinkHref(null),
        onConfirm: () => {
          // Only after the real target was shown.
          window.open(linkHref, '_blank', 'noopener,noreferrer')
          setLinkHref(null)
        },
      }, h('div', { className: 'mw-row', style: { margin: 0 } }, h('span', { className: 'mw-row-main' }, h('b', { style: { whiteSpace: 'normal', wordBreak: 'break-all' } }, linkHref))))
      : null,
  ]
}

/* ------------------------------------------------------------------------ */
/* Accounts: list + guided wizard                                           */
/* ------------------------------------------------------------------------ */

function AccountWizard({ t, client, onClose, onSaved, notify }) {
  // The form survives a failed save and a page reload. The password is
  // deliberately NOT part of the remembered draft: it never leaves the Host.
  const [form, setForm] = useState(() => ({ ...DRAFT_DEFAULTS, ...draftStore.read() }))
  const [password, setPassword] = useState('')
  const [step, setStep] = useState(1)
  const [checks, setChecks] = useState(null)
  const [checking, setChecking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)

  const patch = (changes) => setForm((current) => {
    const next = { ...current, ...changes }
    draftStore.write(next)
    return next
  })
  const bind = (field) => ({ value: form[field] ?? '', onChange: (event) => patch({ [field]: event.target.value }) })

  const basicsFilled = form.address.trim() !== '' && form.imapHost.trim() !== '' && form.username.trim() !== '' && password !== ''

  /** Mostly-known defaults only: hostnames and ports, nothing is discovered. */
  const applyTemplate = () => {
    const domain = form.address.includes('@') ? form.address.split('@')[1] : ''
    patch({
      imapHost: form.imapHost === '' && domain !== '' ? `mail.${domain}` : form.imapHost,
      imapPort: 993,
      smtpHost: form.smtpHost === '' && domain !== '' ? `smtp.${domain}` : form.smtpHost,
      smtpPort: 587,
      usernameFormat: 'domain',
      security: 'system-ca',
    })
    notify('info', t('account.templateApplied'))
  }

  const runChecks = async () => {
    setChecking(true)
    try {
      // Testing happens before the account exists, so the typed password travels
      // with the request instead of being read from the credential store.
      const response = await client.diagnose({ ...form, id: 'draft' }, password)
      if (response.ok !== true) { notify('error', errorText(response.error?.code, response.error?.message)); return }
      setChecks(response.value.steps)
      const allPass = response.value.steps.every((entry) => entry.status === 'pass')
      notify(allPass ? 'success' : 'warn', allPass ? t('diagnose.allPass') : t('diagnose.someFail'))
    } catch (cause) {
      notify('error', errorText('internal', String(cause?.message ?? cause ?? '')))
    } finally {
      setChecking(false)
    }
  }

  const save = async () => {
    setSaving(true)
    try {
      const response = await client.saveAccount(form, password)
      if (response.ok !== true) { notify('error', errorText(response.error?.code, response.error?.message)); return }
      setPassword('')
      // The saved account is now the source of truth; a leftover draft would
      // silently prefill the next one.
      draftStore.clear()
      notify('success', t('account.saved'))
      onSaved(response.value.account)
      onClose()
    } catch (cause) {
      notify('error', errorText('internal', String(cause?.message ?? cause ?? '')))
    } finally {
      setSaving(false)
    }
  }

  const stepLabels = [t('account.step1'), t('account.step2'), t('account.step3')]

  const body = step === 1
    ? [
      h(Field, { key: 'a', label: t('account.address') }, h('input', { className: 'mw-input', type: 'email', placeholder: 'someone@corp.example', autoComplete: 'username', autoFocus: true, ...bind('address') })),
      h(Field, { key: 'h', label: t('account.imapHost') }, h('input', { className: 'mw-input', placeholder: 'mail.corp.example', ...bind('imapHost') })),
      h('div', { key: 'u', className: 'mw-grid2' },
        h(Field, { label: t('account.username') }, h('input', { className: 'mw-input', placeholder: 'CORP\\someone', autoComplete: 'username', ...bind('username') })),
        h(Field, { label: t('account.password') }, h('input', { className: 'mw-input', type: 'password', autoComplete: 'current-password', value: password, onChange: (event) => setPassword(event.target.value) }))),
      h('button', { key: 't', type: 'button', className: 'mw-btn mw-btn-sm', onClick: applyTemplate }, h(Icon, { name: 'mail', size: 13 }), t('account.templateExchange')),
      h('div', { key: 'n', className: 'mw-callout mw-callout-warn' }, h(Icon, { name: 'lock', size: 15 }), t('account.passwordNote')),
      !basicsFilled ? h('div', { key: 'r', className: 'mw-hint', style: { marginTop: 10 } }, t('account.requiredHint')) : null,
    ]
    : step === 2
      ? [
        h('p', { key: 'p', style: { margin: '0 0 12px', color: 'var(--mw-text2)' } }, t('diagnose.hint')),
        checks === null
          ? h('div', { key: 'n', className: 'mw-row' }, h('span', { className: 'mw-row-main' }, h('i', null, t('diagnose.notRun'))))
          : checks.map((entry) => h('div', { key: entry.id, className: 'mw-row', style: { alignItems: 'flex-start' } },
            h('span', { className: 'mw-row-main' },
              h('b', null, t(`diagnose.${entry.id}`)),
              entry.message ? h('i', { style: { whiteSpace: 'normal' } }, entry.message) : null,
              Array.isArray(entry.remedies) ? entry.remedies.map((remedy, index) => h('i', { key: index, style: { whiteSpace: 'normal' } }, `· ${remedy}`)) : null),
            h('span', { className: `mw-badge ${entry.status === 'pass' ? 'mw-badge-ok' : entry.status === 'fail' ? 'mw-badge-fail' : 'mw-badge-skip'}` },
              entry.status === 'pass' ? t('diagnose.pass') : entry.status === 'fail' ? t('diagnose.fail') : t('diagnose.skipped')))),
        h('div', { key: 'b', style: { marginTop: 10 } },
          h('button', { type: 'button', className: 'mw-btn', disabled: checking || !basicsFilled, onClick: runChecks },
            checking ? h(Spinner) : null, checking ? t('account.testing') : (checks === null ? t('diagnose.run') : t('account.test')))),
      ]
      : [
        h(Field, { key: 'l', label: t('account.label') }, h('input', { className: 'mw-input', placeholder: t('account.labelPlaceholder'), ...bind('label') })),
        h(Field, { key: 's', label: t('account.syncRange') }, h('input', { className: 'mw-input', type: 'number', min: 1, ...bind('syncRangeDays') })),
        h('div', { key: 'ai', style: { marginBottom: 12 } }, h(Switch, { checked: form.aiEnabled !== false, onChange: (value) => patch({ aiEnabled: value }) }, t('account.ai'))),
        h('button', { key: 'adv', type: 'button', className: 'mw-disclosure', 'aria-expanded': showAdvanced ? 'true' : 'false', onClick: () => setShowAdvanced((value) => !value) },
          h(Icon, { name: showAdvanced ? 'up' : 'down', size: 13 }), t('account.advanced')),
        showAdvanced
          ? h('div', { key: 'advbody' },
            h('div', { className: 'mw-grid2' },
              h(Field, { label: t('account.imapPort') }, h('input', { className: 'mw-input', type: 'number', ...bind('imapPort') })),
              h(Field, { label: t('account.smtpPort') }, h('input', { className: 'mw-input', type: 'number', ...bind('smtpPort') }))),
            h(Field, { label: t('account.smtpHost') }, h('input', { className: 'mw-input', placeholder: t('account.smtpHostPlaceholder'), ...bind('smtpHost') })),
            h('div', { className: 'mw-grid2' },
              h(Field, { label: t('account.usernameFormat') },
                h('select', { className: 'mw-input', ...bind('usernameFormat') },
                  h('option', { value: 'domain' }, t('account.usernameDomain')),
                  h('option', { value: 'upn' }, t('account.usernameUpn')))),
              h(Field, { label: t('account.security') },
                h('select', { className: 'mw-input', ...bind('security') },
                  h('option', { value: 'system-ca' }, t('account.securitySystem')),
                  h('option', { value: 'pinned' }, t('account.securityPinned')),
                  h('option', { value: 'insecure' }, t('account.securityInsecure'))))),
            form.security === 'pinned'
              ? h(Field, { label: t('account.pinned') }, h('textarea', { className: 'mw-input', rows: 4, ...bind('pinnedCertificate') }))
              : null,
            form.security === 'insecure'
              ? h('div', { className: 'mw-callout mw-callout-err' }, h(Icon, { name: 'alert', size: 15 }), t('account.riskHint'))
              : null)
          : null,
      ]

  const footer = [
    h('button', { key: 'c', type: 'button', className: 'mw-btn is-left', onClick: onClose, disabled: saving }, t('reader.cancel')),
    step > 1 ? h('button', { key: 'p', type: 'button', className: 'mw-btn', disabled: saving, onClick: () => setStep(step - 1) }, t('account.prev')) : null,
    step < 3
      ? h('button', { key: 'n', type: 'button', className: 'mw-btn mw-btn-primary', disabled: step === 1 && !basicsFilled, onClick: () => setStep(step + 1) }, t('account.next'))
      : h('button', { key: 's', type: 'button', className: 'mw-btn mw-btn-primary', disabled: saving || !basicsFilled, onClick: save }, saving ? h(Spinner) : null, saving ? t('account.saving') : t('account.save')),
  ]

  return h(Modal, { t, title: t('account.cardTitle'), icon: 'mail', onClose, width: 560, footer },
    h('p', { style: { margin: '0 0 12px', color: 'var(--mw-text2)', fontSize: 12 } }, t('account.cardSub')),
    h('div', { className: 'mw-steps' }, stepLabels.map((label, index) => h('div', {
      key: label, className: `mw-step${step === index + 1 ? ' is-active' : ''}${step > index + 1 ? ' is-done' : ''}`,
    }, `${index + 1}. ${label}`))),
    body)
}

function AccountsModal({ t, client, accounts, onClose, onChanged, onAdd, notify }) {
  const [removing, setRemoving] = useState(null)
  const [busy, setBusy] = useState(false)

  const toggle = async (account) => {
    const response = await client.disableAccount(account.id, account.enabled !== false)
    if (response.ok !== true) { notify('error', errorText(response.error?.code, response.error?.message)); return }
    notify('success', account.enabled === false ? t('account.toggledOn') : t('account.toggledOff'))
    onChanged()
  }

  const remove = async () => {
    setBusy(true)
    const response = await client.deleteAccount(removing.id)
    setBusy(false)
    if (response.ok !== true) { notify('error', errorText(response.error?.code, response.error?.message)); return }
    setRemoving(null)
    notify('success', t('account.deleted'))
    onChanged()
  }

  return [
    h(Modal, {
      key: 'm', t, title: t('account.manage'), icon: 'user', onClose, width: 600,
      footer: [
        h('button', { key: 'c', type: 'button', className: 'mw-btn', onClick: onClose }, t('nav.close')),
        h('button', { key: 'a', type: 'button', className: 'mw-btn mw-btn-primary', onClick: onAdd }, h(Icon, { name: 'plus', size: 14 }), t('account.add')),
      ],
    },
      h('div', { className: 'mw-label', style: { marginBottom: 8 } }, t('account.list')),
      accounts.length === 0 ? h('div', { className: 'mw-hint' }, t('account.empty')) : null,
      accounts.map((account) => h('div', { key: account.id, className: 'mw-row' },
        h('span', { className: `mw-dot ${account.enabled === false ? 'mw-dot-off' : ''}` }),
        h('span', { className: 'mw-row-main' }, h('b', null, account.label), h('i', null, `${account.address} · ${account.imapHost}:${account.imapPort}`)),
        account.riskyTrust === true ? h('span', { className: 'mw-tag mw-tag-urgent', title: t('account.riskHint') }, t('account.risky')) : null,
        account.pinnedCertificateFingerprint ? h('span', { className: 'mw-tag', title: account.pinnedCertificateFingerprint }, t('account.pinned')) : null,
        account.enabled === false ? h('span', { className: 'mw-tag' }, t('account.disabled')) : h('span', { className: 'mw-tag mw-tag-done' }, t('account.healthy')),
        h('button', { type: 'button', className: 'mw-btn mw-btn-sm', onClick: () => toggle(account) }, account.enabled === false ? t('account.enable') : t('account.disable')),
        h('button', { type: 'button', className: 'mw-icon-btn mw-btn-ghost-danger', 'aria-label': t('account.remove'), title: t('account.remove'), onClick: () => setRemoving(account) }, h(Icon, { name: 'trash', size: 15 }))))),
    removing !== null
      ? h(ConfirmModal, {
        key: 'del', t, title: t('account.deleteTitle'), danger: true, confirmLabel: t('account.removeConfirmAction'), busy,
        onCancel: () => setRemoving(null), onConfirm: remove,
      }, h('p', { style: { margin: '0 0 10px' } }, t('account.removeConfirm')),
        h('div', { className: 'mw-row', style: { margin: 0 } }, h('span', { className: 'mw-row-main' }, h('b', null, removing.label), h('i', null, removing.address))))
      : null,
  ]
}

/* ------------------------------------------------------------------------ */
/* Model choice                                                             */
/* ------------------------------------------------------------------------ */

function ModelModal({ t, client, onClose, notify }) {
  const [info, setInfo] = useState(null)
  const [provider, setProvider] = useState('')
  const [model, setModel] = useState('')
  const [effort, setEffort] = useState('')
  const [models, setModels] = useState([])
  const [efforts, setEfforts] = useState([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void (async () => {
      const response = await client.modelGet()
      if (response.ok !== true) {
        notify('error', errorText(response.error?.code, response.error?.message))
        setInfo({ providers: [], saved: null, effective: null, source: 'none' })
        return
      }
      const value = response.value
      setInfo(value)
      const start = value.saved ?? value.effective
      setProvider(start?.provider ?? value.providers[0]?.id ?? '')
      setModel(start?.model ?? '')
      setEffort(value.saved?.reasoningEffort ?? '')
    })()
  }, [client])

  useEffect(() => {
    if (provider === '') { setModels([]); return undefined }
    let cancelled = false
    void (async () => {
      const response = await client.modelModels(provider)
      if (!cancelled) setModels(response.ok === true ? response.value.models : [])
    })()
    return () => { cancelled = true }
  }, [client, provider])

  useEffect(() => {
    if (provider === '' || model.trim() === '') { setEfforts([]); return undefined }
    let cancelled = false
    const timer = setTimeout(async () => {
      const response = await client.modelEfforts(provider, model.trim())
      if (cancelled) return
      const list = response.ok === true ? response.value.efforts : []
      setEfforts(list)
      // An effort the chosen model does not offer would be refused on every run.
      setEffort((current) => (list.some((entry) => entry.id === current) ? current : ''))
    }, 250)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [client, provider, model])

  const save = async (clear) => {
    setSaving(true)
    const response = await client.modelPut(clear
      ? { clear: true }
      : { provider, model: model.trim(), ...(effort === '' ? {} : { reasoningEffort: effort }) })
    setSaving(false)
    if (response.ok !== true) { notify('error', errorText(response.error?.code, response.error?.message)); return }
    notify('success', clear ? t('model.cleared') : t('model.saved'))
    onClose()
  }

  const current = info?.effective
  return h(Modal, {
    t, title: t('model.title'), icon: 'sparkle', onClose, width: 520,
    footer: [
      h('button', { key: 'd', type: 'button', className: 'mw-btn is-left', disabled: saving || info === null || info.saved === null, onClick: () => save(true) }, t('model.useDefault')),
      h('button', { key: 'c', type: 'button', className: 'mw-btn', onClick: onClose }, t('reader.cancel')),
      h('button', { key: 's', type: 'button', className: 'mw-btn mw-btn-primary', disabled: saving || info === null || provider === '' || model.trim() === '', onClick: () => save(false) }, saving ? h(Spinner) : null, t('model.save')),
    ],
  },
    info === null
      ? h('div', { className: 'mw-skel', style: { height: 120 } })
      : [
        h('p', { key: 'i', style: { margin: '0 0 12px', color: 'var(--mw-text2)' } }, t('model.intro')),
        h('div', { key: 'cur', className: 'mw-row' },
          h('span', { className: 'mw-row-main' },
            h('i', null, t('model.current')),
            h('b', null, current ? `${current.provider} / ${current.model}${current.reasoningEffort ? ` · ${current.reasoningEffort}` : ''}` : t('model.none'))),
          h('span', { className: `mw-tag ${info.source === 'saved' ? 'mw-tag-todo' : ''}` }, info.source === 'saved' ? t('model.sourceSaved') : t('model.sourceDefault'))),
        h(Field, { key: 'p', label: t('model.provider') },
          h('select', { className: 'mw-input', value: provider, onChange: (event) => { setProvider(event.target.value); setModel('') } },
            info.providers.length === 0 ? h('option', { value: provider }, provider || '—') : null,
            info.providers.map((entry) => h('option', { key: entry.id, value: entry.id }, entry.name)))),
        h(Field, { key: 'm', label: t('model.model'), hint: models.length === 0 ? t('model.typeHint') : null },
          h('input', { className: 'mw-input', list: 'mw-model-options', value: model, onChange: (event) => setModel(event.target.value), placeholder: t('model.modelPlaceholder') }),
          h('datalist', { id: 'mw-model-options' }, models.map((entry) => h('option', { key: entry.id, value: entry.id }, entry.name)))),
        h(Field, { key: 'e', label: t('model.effort'), hint: efforts.length === 0 ? t('model.noEfforts') : null },
          h('select', { className: 'mw-input', value: effort, disabled: efforts.length === 0, onChange: (event) => setEffort(event.target.value) },
            h('option', { value: '' }, t('model.effortDefault')),
            efforts.map((entry) => h('option', { key: entry.id, value: entry.id }, entry.name)))),
        h('div', { key: 'w', className: 'mw-callout' }, h(Icon, { name: 'info', size: 15 }), t('model.scopeNote')),
      ])
}

/* ------------------------------------------------------------------------ */
/* Privacy rules                                                            */
/* ------------------------------------------------------------------------ */

function PrivacyModal({ t, client, onClose, notify, autoImages, onAutoImages }) {
  const [rules, setRules] = useState(null)
  const [keyword, setKeyword] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void (async () => {
      const response = await client.privacy()
      if (response.ok === true) setRules(response.value.rules)
      else { setRules({ enabled: false, keywords: [], matchScope: null }); notify('error', errorText(response.error?.code, response.error?.message)) }
    })()
  }, [client])

  const addKeyword = () => {
    const word = keyword.trim()
    if (word === '' || rules === null) return
    if (rules.keywords.some((entry) => entry.toLocaleLowerCase() === word.toLocaleLowerCase())) { notify('warn', t('privacy.keywordExists')); return }
    setRules({ ...rules, keywords: [...rules.keywords, word] })
    setKeyword('')
  }

  const save = async () => {
    setSaving(true)
    const response = await client.savePrivacy(rules)
    setSaving(false)
    if (response.ok !== true) { notify('error', errorText(response.error?.code, response.error?.message)); return }
    notify('success', t('privacy.saved'))
    onClose()
  }

  const scopes = [[null, t('privacy.scopeNone')], ['subject', t('privacy.scopeSubject')], ['body', t('privacy.scopeBody')], ['both', t('privacy.scopeBoth')]]

  return h(Modal, {
    t, title: t('privacy.title'), icon: 'shield', onClose, width: 520,
    footer: [
      h('button', { key: 'c', type: 'button', className: 'mw-btn', onClick: onClose }, t('reader.cancel')),
      h('button', { key: 's', type: 'button', className: 'mw-btn mw-btn-primary', disabled: rules === null || saving, onClick: save }, saving ? h(Spinner) : null, t('privacy.save')),
    ],
  },
    rules === null
      ? h('div', { className: 'mw-skel', style: { height: 120 } })
      : [
        h('p', { key: 'i', style: { margin: '0 0 12px', color: 'var(--mw-text2)' } }, t('privacy.intro')),
        h('div', { key: 'sw', style: { marginBottom: 6 } }, h(Switch, { checked: rules.enabled, onChange: (value) => setRules({ ...rules, enabled: value }) }, t('privacy.enabled'))),
        !rules.enabled ? h('div', { key: 'off', className: 'mw-hint', style: { marginBottom: 10 } }, t('privacy.offNote')) : null,
        h('div', { key: 'sc', className: 'mw-field', style: { marginTop: 12 } },
          h('label', null, t('privacy.scope')),
          h('div', { className: 'mw-seg', style: { alignSelf: 'flex-start' } },
            scopes.map(([value, label]) => h('button', {
              key: label, type: 'button', className: `mw-seg-tab${rules.matchScope === value ? ' is-active' : ''}`,
              onClick: () => setRules({ ...rules, matchScope: value }),
            }, label)))),
        h('div', { key: 'kw', className: 'mw-field' },
          h('label', null, t('privacy.keywords')),
          rules.keywords.length > 0
            ? h('div', { className: 'mw-chips' }, rules.keywords.map((word) => h('span', { key: word, className: 'mw-chip' }, word,
              h('button', { type: 'button', className: 'mw-chip-x', 'aria-label': `${t('privacy.remove')} ${word}`, onClick: () => setRules({ ...rules, keywords: rules.keywords.filter((entry) => entry !== word) }) }, h(Icon, { name: 'close', size: 12 })))))
            : null,
          h('div', { style: { display: 'flex', gap: 8 } },
            h('input', {
              className: 'mw-input', value: keyword, placeholder: t('privacy.keywordPlaceholder'),
              onChange: (event) => setKeyword(event.target.value),
              onKeyDown: (event) => { if (event.key === 'Enter') { event.preventDefault(); addKeyword() } },
            }),
            h('button', { type: 'button', className: 'mw-btn', disabled: keyword.trim() === '', onClick: addKeyword }, h(Icon, { name: 'plus', size: 14 }), t('privacy.add')))),
        h('div', { key: 'w', className: 'mw-callout mw-callout-warn' }, h(Icon, { name: 'info', size: 15 }), t('gate.warning')),
        h('div', { key: 'img', className: 'mw-field', style: { marginTop: 16, marginBottom: 0 } },
          h(Switch, { checked: autoImages, onChange: onAutoImages }, t('privacy.autoImages')),
          h('div', { className: 'mw-hint' }, t('privacy.autoImagesHint'))),
      ])
}

/* ------------------------------------------------------------------------ */
/* App                                                                      */
/* ------------------------------------------------------------------------ */

function App({ t, connection }) {
  const client = useClient(connection, t)
  const rootRef = useRef(null)
  const [accounts, setAccounts] = useState(null)
  const [activeId, setActiveId] = useState(null)
  const [selection, setSelection] = useState(null)
  const [paneOpen, setPaneOpen] = useState(false)
  const [mailKey, setMailKey] = useState(0)
  const [todoKey, setTodoKey] = useState(0)
  const [accountKey, setAccountKey] = useState(0)
  const [badge, setBadge] = useState({ unread: 0, openTodos: 0 })
  const [tab, setTab] = useState('inbox')
  const [total, setTotal] = useState(0)
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [withAttachments, setWithAttachments] = useState(false)
  const [importantOnly, setImportantOnly] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [modal, setModal] = useState(null)
  const [imagesAllowed, setImagesAllowed] = useState(false)
  const [autoImages, setAutoImages] = useState(() => prefStore.read().autoImages)
  const [toasts, setToasts] = useState([])
  const [width, setWidth] = useState(1200)

  const notify = useCallback((kind, text) => {
    toastSeq += 1
    const id = toastSeq
    setToasts((current) => [...current.slice(-3), { id, kind, text }])
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), kind === 'error' || kind === 'warn' ? 7000 : 3200)
  }, [])
  const closeToast = useCallback((id) => setToasts((current) => current.filter((toast) => toast.id !== id)), [])
  const closeFilter = useCallback(() => setFilterOpen(false), [])
  const filterRef = useDismiss(filterOpen, closeFilter)
  const closeModal = useCallback(() => setModal(null), [])
  const setAuto = useCallback((value) => {
    setAutoImages(value)
    prefStore.write({ autoImages: value })
    notify('success', value ? t('reader.autoOn') : t('reader.autoOff'))
  }, [notify, t])

  useEffect(() => {
    const node = rootRef.current
    if (node === null) return undefined
    const measure = () => setWidth(node.clientWidth || 1200)
    measure()
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(measure)
      observer.observe(node)
      return () => observer.disconnect()
    }
    return undefined
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 250)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      const response = await client.accounts(controller.signal)
      if (controller.signal.aborted) return
      if (response.ok === true) setAccounts(response.value.accounts)
      else { setAccounts([]); notify('error', errorText(response.error?.code, response.error?.message)) }
    })()
    return () => controller.abort()
  }, [client, accountKey, notify])

  const activeAccount = useMemo(() => {
    if (accounts === null) return undefined
    return accounts.find((account) => account.id === activeId && account.enabled !== false)
      ?? accounts.find((account) => account.enabled !== false)
  }, [accounts, activeId])

  useEffect(() => {
    if (activeAccount === undefined) return undefined
    const controller = new AbortController()
    let timer
    const tick = async () => {
      const response = await client.badge({ accountId: activeAccount.id }, controller.signal)
      if (controller.signal.aborted) return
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
  }, [client, activeAccount, mailKey, todoKey])

  const sync = useCallback(async () => {
    if (activeAccount === undefined || syncing) return
    setSyncing(true)
    const started = await client.sync(activeAccount.id)
    if (started.ok !== true) {
      setSyncing(false)
      notify('error', t('sync.failed', { message: errorText(started.error?.code, started.error?.message) }))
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
    // A failed sync used to look exactly like "nothing happened".
    if (last !== null && typeof last.error === 'string' && last.error !== '') notify('error', t('sync.failed', { message: last.error }))
    else notify('success', t('sync.done'))
    setMailKey((value) => value + 1)
  }, [client, activeAccount, syncing, notify, t])

  const selectMail = useCallback((mail) => {
    setImagesAllowed(false)
    setSelection({ accountId: mail.accountId ?? activeAccount?.id, folder: mail.folder, uid: mail.uid })
    setPaneOpen(true)
  }, [activeAccount])

  const openMailById = useCallback((mailId) => {
    setImagesAllowed(false)
    setSelection({ accountId: mailId.accountId, folder: mailId.folder, uid: mailId.uid })
    setPaneOpen(true)
  }, [])

  const clearFilters = useCallback(() => {
    setUnreadOnly(false); setWithAttachments(false); setImportantOnly(false); setSearch(''); setFilterOpen(false)
  }, [])

  const bumpTodos = useCallback(() => setTodoKey((value) => value + 1), [])
  const refreshAccounts = useCallback(() => { setAccountKey((value) => value + 1); setMailKey((value) => value + 1) }, [])

  const narrow = width < 720
  const compact = width < 960
  const frameClass = `mw-root${narrow ? ' mw-narrow' : ''}${compact ? ' mw-compact' : ''}`

  const modals = [
    modal === 'accounts' && accounts !== null
      ? h(AccountsModal, { key: 'accounts', t, client, accounts, notify, onClose: closeModal, onChanged: refreshAccounts, onAdd: () => setModal('wizard-from-list') })
      : null,
    // The list stays mounted under the wizard so cancelling returns to it.
    modal === 'wizard-from-list' && accounts !== null
      ? h(AccountsModal, { key: 'accounts-under', t, client, accounts, notify, onClose: closeModal, onChanged: refreshAccounts, onAdd: () => {} })
      : null,
    modal === 'wizard' || modal === 'wizard-from-list'
      ? h(AccountWizard, {
        key: 'wizard', t, client, notify,
        onClose: () => setModal(modal === 'wizard-from-list' ? 'accounts' : null),
        onSaved: (account) => { refreshAccounts(); if (account?.id) setActiveId(account.id) },
      })
      : null,
    modal === 'model' ? h(ModelModal, { key: 'model', t, client, notify, onClose: closeModal }) : null,
    modal === 'privacy' ? h(PrivacyModal, { key: 'privacy', t, client, notify, onClose: closeModal, autoImages, onAutoImages: setAuto }) : null,
    modal === 'todo' ? h(TodoModal, { key: 'todo', t, client, notify, onClose: closeModal, onCreated: bumpTodos }) : null,
    h(ToastHost, { key: 'toasts', toasts, onClose: closeToast, t }),
  ]

  const topbar = (hasAccount) => h('header', { className: 'mw-topbar' },
    h('strong', { className: 'mw-brand' }, t('title')),
    hasAccount
      ? h(AccountSwitcher, { t, accounts, activeId: activeAccount?.id, onPick: setActiveId, onManage: () => setModal('accounts') })
      : null,
    hasAccount
      ? h('label', { className: 'mw-search' }, h(Icon, { name: 'search', size: 14 }),
        h('input', { type: 'search', value: search, placeholder: t('list.searchPlaceholder'), 'aria-label': t('list.search'), onChange: (event) => setSearch(event.target.value) }))
      : null,
    h('div', { className: 'mw-spacer' },
      h('button', { type: 'button', className: 'mw-btn', onClick: () => setModal('model') }, h(Icon, { name: 'sparkle', size: 14 }), t('model.button')),
      h('button', { type: 'button', className: 'mw-btn', onClick: () => setModal('privacy') }, h(Icon, { name: 'shield', size: 14 }), t('privacy.title')),
      h('button', { type: 'button', className: 'mw-btn', onClick: () => setModal('accounts') }, h(Icon, { name: 'user', size: 14 }), t('nav.accounts')),
      hasAccount
        ? h('button', { type: 'button', className: 'mw-btn mw-btn-primary', disabled: syncing, onClick: sync },
          syncing ? h(Spinner) : h(Icon, { name: 'sync', size: 14 }), syncing ? t('list.syncing') : t('list.sync'))
        : null))

  if (accounts === null) {
    return h('div', { className: frameClass, ref: rootRef },
      topbar(false),
      h('div', { className: 'mw-empty' }, h(Spinner, { size: 20 }), h('div', null, t('loading'))),
      modals)
  }

  if (activeAccount === undefined) {
    const none = accounts.length === 0
    return h('div', { className: frameClass, ref: rootRef },
      topbar(false),
      h(Empty, {
        icon: 'mail',
        title: none ? t('emptyTitle') : t('account.allDisabledTitle'),
        action: h('button', { type: 'button', className: 'mw-btn mw-btn-primary', onClick: () => setModal(none ? 'wizard' : 'accounts') },
          h(Icon, { name: none ? 'plus' : 'user', size: 14 }), none ? t('emptyAccountAction') : t('nav.manageAccounts')),
      }, none ? t('emptyBody') : t('account.allDisabledBody')),
      modals)
  }

  const filterCount = [unreadOnly, withAttachments, importantOnly].filter(Boolean).length
  const toggleItem = (label, value, setter) => h('button', { type: 'button', role: 'menuitemcheckbox', 'aria-checked': value ? 'true' : 'false', className: 'mw-menu-item', onClick: () => setter(!value) },
    h('span', { style: { flex: 1 } }, label), value ? h(Icon, { name: 'check', size: 14 }) : null)

  const listColumn = h('section', { className: `mw-list${narrow && paneOpen ? ' is-hidden' : ''}`, 'aria-label': t('list.title') },
    h('div', { className: 'mw-list-head' },
      h('div', { className: 'mw-seg', role: 'tablist' },
        h('button', { type: 'button', role: 'tab', 'aria-selected': tab === 'inbox' ? 'true' : 'false', className: `mw-seg-tab${tab === 'inbox' ? ' is-active' : ''}`, onClick: () => setTab('inbox') }, `${t('nav.inbox')} ${total}`),
        h('button', { type: 'button', role: 'tab', 'aria-selected': tab === 'todos' ? 'true' : 'false', className: `mw-seg-tab${tab === 'todos' ? ' is-active' : ''}`, onClick: () => setTab('todos') }, `${t('nav.todos')} ${badge.openTodos ?? 0}`)),
      h('div', { style: { position: 'relative', marginLeft: 'auto' }, ref: filterRef },
        tab === 'inbox'
          ? h('button', { type: 'button', className: 'mw-btn mw-btn-sm', 'aria-haspopup': 'menu', 'aria-expanded': filterOpen ? 'true' : 'false', onClick: () => setFilterOpen((value) => !value) },
            h(Icon, { name: 'filter', size: 12 }), filterCount > 0 ? `${t('filter.title')} ${filterCount}` : t('filter.title'), h(Icon, { name: 'down', size: 12 }))
          : h('button', { type: 'button', className: 'mw-btn mw-btn-sm', onClick: () => setModal('todo') }, h(Icon, { name: 'plus', size: 12 }), t('todos.add')),
        filterOpen && tab === 'inbox'
          ? h('div', { className: 'mw-menu mw-menu-right', role: 'menu' },
            toggleItem(t('list.unreadOnly'), unreadOnly, setUnreadOnly),
            toggleItem(t('list.withAttachments'), withAttachments, setWithAttachments),
            toggleItem(t('filter.important'), importantOnly, setImportantOnly),
            h('div', { className: 'mw-menu-sep' }),
            h('button', { type: 'button', role: 'menuitem', className: 'mw-menu-item', onClick: clearFilters }, h('span', { style: { flex: 1 } }, t('filter.clearAll'))))
          : null)),
    tab === 'inbox'
      ? h(MailList, {
        t, client, accountId: activeAccount.id, selected: selection, onSelect: selectMail, search: debounced,
        unreadOnly, withAttachments, importantOnly, mailKey, onTotal: setTotal, notify, onClear: clearFilters,
      })
      : h(TodoList, { t, client, todoKey, onChanged: bumpTodos, onOpenMail: openMailById, notify }))

  const pane = h('section', { className: `mw-pane${narrow && !paneOpen ? ' is-hidden' : ''}` },
    selection === null
      ? h(Empty, { icon: 'mail', title: t('reader.noSelection') })
      : h(ReaderPane, {
        key: `${selection.accountId}:${selection.folder}:${selection.uid}`,
        t, client, selection, imagesAllowed: imagesAllowed || autoImages, notify,
        onImages: () => setImagesAllowed(true),
        onAlways: () => setAuto(true),
        onBack: () => setPaneOpen(false),
        onTodoAdded: bumpTodos,
      }))

  return h('div', { className: frameClass, ref: rootRef },
    topbar(true),
    h('div', { className: 'mw-body' }, listColumn, pane),
    modals)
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
  const bound = locale !== undefined && typeof locale.bind === 'function'
    ? locale.bind(LOCALE_NS)
    : (key) => ZH_DICT[key] ?? EN_DICT[key] ?? key
  // Interpolate here too, so `{count}` never shows if the bound lookup does not
  // substitute parameters itself.
  const t = (key, params) => applyParams(bound(key, params), params)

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
		exports.collectRemoteImages = collectRemoteImages;
		exports.toDataUrl = toDataUrl;
		exports.nextIndex = nextIndex;
		exports.dictionaries = { zh: ZH_DICT, en: EN_DICT };
		exports.readEnvelope = readEnvelope;
		return module.exports;
	}
});
