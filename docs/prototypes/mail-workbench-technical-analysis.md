# 邮件工作台技术分析：候选 npm 依赖与需要自研的部分

本文针对 [`mail-workbench-prototype.html`](./mail-workbench-prototype.html) 与 [`mail-workbench.md`](./mail-workbench.md) 记录的原型，
做**实现前**的技术拆解：需求如何落成技术能力、哪些能力有可用的 npm 依赖、哪些必须自己写。

原型本身不联网、不调模型、不持久化，所以这里的结论**不来自原型代码**，而来自三类核实：

- 运行环境事实：从本机已安装的 DSH 读取，用 `cordis_inspect_query` 与安装目录的源码/README 核对；
- 依赖事实：2026-11-18 直接查 npm registry、unpkg 包内容与各包类型声明，不依赖记忆；
- 外部事实：Microsoft Learn 官方文档、Node 官方 API，文中给出链接。

## 修订记录

**2026-11-18 第二轮**：本文经 `claude-opus-5-5` 子代理逐条审查后修订。审查推翻了本版之前的五处结构性判断：

| 原结论 | 修订后 | 影响章节 |
| --- | --- | --- |
| Host↔Client 走 `webServer` 裸 HTTP 路由 | 改走 `connection.fetch.register` + `connection.rpc.call` | 接口草案 |
| 邮件缓存全放 `storageDomain` | 小表走 `storageDomain`，邮件索引走插件自有 `node:sqlite` + FTS5 | §2、持久化 |
| Exchange「IMAP 直接可用，XOAUTH2 可兜底」 | IMAP4 默认未启用；本地部署 IMAP **没有**现代认证退路 | §1、风险 1 |
| 游标（`uidNext`）能实现已读同步 | 只能发现新邮件；flags/删除需 CONDSTORE 或周期对账 | §1 |
| 自签名证书开 `rejectUnauthorized:false` | 默认读系统 CA；自签名走「仅信任此证书」，逃生开关降级 | §1、风险 3 |

另新增 P-1 连通性 spike、Host→Client 推送通道、`inject` 硬依赖清单、凭据明文披露等。
审查中标注「未核实」的判断，本文一律保留该标注，不当作既定事实。

## 范围决策（本轮定稿）

原型覆盖的形状是演示用的全覆盖；实现前先收敛范围，以下七条是本轮拍板的结果，后文全部按此展开。

| 决策 | 结果 | 技术影响 |
| --- | --- | --- |
| POP3 | **移出范围** | 删掉自研 POP3 客户端、`UIDL` 去重、"服务器保留副本"开关；原型里的第二个账号（POP3）在实现里改为 IMAP/SMTP |
| Exchange | **不做 Exchange 专用协议**，收敛为 IMAP4 + SMTP | 内网 Exchange 走原生 IMAP4/SMTP 服务 + **Basic 认证 over TLS**；不做 EWS、不做图模型。**前提是管理员已启用 IMAP4 并允许 Basic**，见 §1 |
| 安全强度 | **够用即可**，不以安全硬化为目标 | 不做本地缓存加密、不做 DKIM/SPF 校验；但**保留证书校验**（系统 CA + 仅信任此证书）与"阻断脚本 + 发送前校验"这类低成本项 |
| 代理 | **移入 P3**，先不做 | 现有 `network-proxy` 覆盖不到 IMAP/SMTP 原始 socket，且内网访问邮箱通常不出网；详见 §7 |
| 日志 | **源头不记录**，不指望事后拦截 | 先给 `imapflow` / `nodemailer` 关掉自带日志，插件自己也不把主题/地址/正文写进日志；DSH 没有可供插件挂接的日志过滤服务（见 §9） |
| Host↔Client 通道 | **复用 `connection` 服务**，不用裸 `webServer` 路由 | 业务 RPC 走 `connection.fetch.register`，客户端走 `connection.rpc.call`；与 `network-proxy`、`mentor`、`auth-gateway` 同构 |
| 存储 | **分两档**：权威小表用 `storageDomain`，邮件索引用 `node:sqlite` | 本机只装了 JSON 后端，`single` 布局整文件重写，不适合邮件缓存 |

## 事实基线

以下结论都对应本机这一份安装，换版本要重新核对。

| 事实 | 值 | 核实方式 |
| --- | --- | --- |
| DSH 版本 | `0.2.2-rc.3` | `resources/runtime/primary-runtime/runtime.json`、可执行文件版本信息 |
| Host 运行时 | **Node.js 24.21.0**（独立 Node runtime，非 Electron 主进程） | `resources/runtime/versions.json`、`runtime.json` |
| 平台 | win32 x64 | `runtime.json` |
| 仓库既有插件形态 | 手写 `window.__ModuleLoader__.load({ id, factory })` 客户端模块，`React.createElement`，无 JSX 构建步骤 | `git-graph/client.js` 头部与正文 |
| 仓库既有 Host↔Client 通道 | `connection.fetch.register({ path: '/api/<name>', methods: ['POST'], requestBody: 'buffered', fetch })` + 客户端 `connection.rpc.call('/api', <name>, payload, signal)` | `network-proxy/index.js`（注册）、`network-proxy/client.js`（调用）、`mentor/lib/mentor.js`、`auth-gateway/lib/settings-rpc.js` |
| 重资产依赖的既有做法 | 大型浏览器资源（monaco、markdown-it）**不打进 `client.js`**，由 Host 以路由形式原样提供 | `git-graph/index.js`、`git-graph/README.md` |
| 裸 `webServer` 路由无鉴权 | README 原文："No server-wide authentication or origin policy — route owners … enforce their own request policy" | `@deepseek-ai/dsh-host-webserver/README.md`（Known Limitations） |
| `webServer` 只服务浏览器 | README 原文："It serves browsers only; Electron loads dist over `file://` and carries fetch over an IPC bridge" | 同上（Summary） |
| 已安装的存储后端 | **只有 `dsh-storage-json`**；`dsh-storage-sqlite` 本安装不存在 | 直接读包目录（后者 not found） |
| JSON 后端布局语义 | 默认 `single`「一个完整 `<unit>.json`」；`per-record` 每记录一文件，key 必须匹配 `[a-zA-Z0-9_-]+`；无跨表事务 | `@deepseek-ai/dsh-storage-json/README.md` |
| `storageDomain` 契约 | `open(spec)` 载入并逐条 zod 校验；**调用方自己持有 handle 并在 `ctx.effect` 里 close**；spec 需 `name`/`version`/`tables`/可选 `global`、`layout`、`compatibleVersions`、`invalidRecords` | `cordis_inspect_query` host `storageDomain` |
| `KvTable` 能力 | `get/entries/keys/size/put/delete/deleteMany/update`，**无索引、无查询、无排序** | 同上 |
| 内置 SQLite 可用 | `node:sqlite` 的 `DatabaseSync` 在本机 Node 上可用；DSH 自己的 `dsh-session-query-sqlite` 就用它做 FTS5 | 本地 `node -e` 验证；该包 `package.json` 自述 "Concrete ctx.sessionQuery backend with SQLite FTS5 search" |
| 系统 CA 可读 | `tls.getCACertificates('system')` 返回 87 张证书（Windows 根存储）、`'default'` 返回 120 张 | 本地 Node 24.19.0 实测 |
| `main` 槽位 | keyed；当前占用 `conversation`/`plugins`/`schedules`；注册参数只有 `key`；"Central panel selected by sidebar entry id" | `cordis_inspect_query` client `Slots` |
| `sidebar.panellist` | **list** 槽位，注册参数 `{ id, order, label }`；由 factory `sidebar.panel.icon` 声明；"Each list id addresses the matching main panel"；图标组件收到的 owner props 为 `{ size, active }` | 同上 |
| `ctx.layout.selectPanel` | `selectPanel(panelId: MainPanelId \| null): void`，未注册的 key 会抛错 | `cordis_inspect_query` client `Service` |
| `ctx.llm.stream` | `stream(options: GenerateOptions)`；`GenerateOptions` = `provider`/`model`/`reasoningEffort`/`messages`/`system`/`tools`/`toolHistory`/`temperature`/`maxTokens`/`stop`/`signal`/`sessionId`/`purpose`，**没有 `response_format`、没有 `tool_choice`** | `cordis_inspect_query` host `llm` |
| `ctx.credentials` | `resolve`/`describe`/`set`/`unset`/`readRecord`/`describeRecord`/`listRecords`/`modifyRecord`/`deleteRecord` | 同上 |
| `ctx.configEditor` | `entries()`/`configuration()`/`edit(entry, change)` | 同上 |
| `ctx.timer` | `timeout`/`interval`/`throttle`/`debounce` | 同上 |
| 邮件协议认证能力 | `imapflow` 的 `AuthOptions` 只有 `user`/`pass`/`accessToken`/`loginMethod`（`'LOGIN'`/`'AUTH=LOGIN'`/`'AUTH=PLAIN'`）/`authzid`，**没有 NTLM/GSSAPI** | `imapflow@2.12.1` 的 `dist/cjs/types.d.ts` |
| 代理插件现状 | `network-proxy` 只替换 undici 全局 dispatcher，**不覆盖原始 socket**，**不对外提供 Cordis 服务**；`inject = ['connection','settings']` | `network-proxy/lib/proxy.js`、`index.js` |

Node 24.21.0 这个事实让下文多数依赖的 `engines` 约束（含要求 Node ≥22.12 的 `sanitize-html`）都满足；
`nodemailer`、`imapflow`、`mailparser` 只要求 Node ≥20。

## 需求 → 技术能力映射

原型可观察到的功能面，逐条对应到技术域（已按本轮范围删除 POP3）。工作量分级：**S**（数天）、**M**（1–2 周）、**L**（3 周以上）。

| 原型能力 | 技术域 | 有依赖可借 | 需自研 | 规模 |
| --- | --- | --- | --- | --- |
| 添加账号：地址→自动探测→连接检测→同步与 AI | 探测/校验 | 无 | 服务商模板预填、分项检测、系统 CA 与「仅信任此证书」 | M |
| 多账号、文件夹、IMAP/SMTP 收发 | 协议接入 | IMAP: `imapflow`；SMTP: `nodemailer` | 会话生命周期、多账号并发 | L |
| 拉取邮件、未读/已读、上次同步时间 | 同步引擎 | 部分（IMAP 提供协议原语） | UID 游标、flags/删除对账、去重、增量、退避 | L |
| 邮件列表、搜索、筛选、待回复/待办视图 | 本地索引 + UI | 列表虚拟化（`@tanstack/react-virtual`） | FTS5 索引、查询/过滤/排序、跨文件夹聚合 | M–L |
| 阅读区、AI 行动条、可展开面板、抽屉 | UI | 无 | 三栏布局、容器查询、窄屏切换、键盘导航 | L |
| HTML 邮件正文渲染（含外部图片、链接） | 渲染 | 服务端净化 `sanitize-html` | `cid:` 内联、图片代理、链接拦截、沙箱 iframe + CSP | M |
| 撰写：To/CC/BCC 芯片、联系人组、AI 建议收件人 | 编辑器 UI | 地址解析 `email-addresses` | 芯片输入、**本地自定义组**展开、去重、外部域标注、注入防护 | M |
| 发送：群发 / 逐个单发、模板、纯文本镜像 | 发送管线 | SMTP+MIME `nodemailer` | 逐个单发扇出、三段模板 HTML、纯文本镜像、发送前阻断、**APPEND 已发送 + `\Answered`** | M |
| `⟦需确认⟧` 占位符阻断发送 | 校验 | 无 | 占位符识别、发送前状态机 | S |
| 预览：桌面/手机/深色/纯文本 | UI | 无 | 四种渲染形态（纯文本需生成器） | M |
| AI 分析：摘要、回复建议、待办、待答问题 | 模型调用 | DSH `ctx.llm.stream` | 提示词、结构化 JSON 校验/修复、截断预算 | M |
| 隐私闸门：关键词规则、默认不勾选、确认框、单封二次确认 | 策略状态机 | 无 | fail-closed 状态机、规则变更重算、轻量操作记录 | M |
| 跨邮件待办、截止时间（"今天 18:00 前""本周五"） | 抽取 + 时间解析 | 无 | 截止时间归一化到 ISO、逾期判定 | M |
| 账号凭据 | 凭据 | DSH `credentials` | 记录写入与读取（**明文落盘，需披露**） | S |
| 邮件缓存与草稿持久化 | 存储 | DSH `storageDomain`（小表）+ `node:sqlite`（索引） | schema、迁移、清理、进程锁 | M |
| 连接诊断 | 可观测 | 无 | 分项诊断读数 | S–M |

## 分域技术需求

### 1. 接入与同步引擎

**Exchange 的前置条件（本轮定稿，先确认再动手）**。

内网 Exchange **在管理员启用后**才提供 IMAP4 与 SMTP。这是三个独立条件，缺一不可：

1. `MSExchangeIMAP4` 与 `MSExchangeIMAP4BE` 两个服务已启动 —— 官方文档明说 "By default, IMAP4 client
   connectivity isn't enabled in Exchange"（[Enable and configure IMAP4 on an Exchange server
   ](https://learn.microsoft.com/en-us/exchange/clients/pop3-and-imap4/configure-imap4)，适用 2016/2019/SE）；
2. IMAP 的 `LoginType` 与认证策略允许 **Basic over TLS**；
3. 已配置**认证 SMTP 提交**（Client Frontend 接收连接器，587 + STARTTLS）及其速率/收件人上限，
   且目标账号 `Set-CASMailbox -ImapEnabled $true`。

**关键更正：本地部署的 IMAP 没有现代认证退路。** Exchange on-prem 的 ADFS 现代认证协议支持表把
IMAP、POP 明确列为不支持；混合现代认证（HMA）同样不覆盖未列出的协议
（[Enable Modern Auth in Exchange Server on-premises
](https://learn.microsoft.com/en-us/exchange/plan-and-deploy/post-installation-tasks/enable-modern-auth-in-exchange-server-on-premises?view=exchserver-2019)，
"Protocols that work with ADFS Modern Auth" 一节）。所以"改成 XOAUTH2"这条路
**只对 Exchange Online 成立**，对本文的场景不成立。

因此若组织只允许 NTLM，真正的选项只剩两条：请管理员为 IMAP 放开 Basic over TLS（最省），
或放弃。**不建议自研 NTLM SASL**：`imapflow` 没有自定义 `AUTHENTICATE` 机制的扩展点，要做就得 fork；
且 Node 17 起 OpenSSL 3 不再提供 MD4，NTLM 需要自带纯 JS 的 MD4 实现（此段为经验判断，未逐一核实）。

**错误分类要诚实**：探测向导能识别的只有"服务器 CAPABILITY 未宣告 `AUTH=PLAIN`/LOGIN"这一类。
认证策略拦截 Basic 时，服务器通常照样宣告 PLAIN 再返回 `NO`，在协议层与密码错误**无法区分**（经验判断，未核实）。
所以 UI 文案应写"服务器拒绝了用户名密码或该登录方式"，不要断言"该服务器只接受 NTLM"。

EWS 不再作为落地路径：微软已排定 Exchange Online 的 EWS 于 2026-10 起全局停用、2027-04 完全停用
（[官方说明](https://learn.microsoft.com/en-us/exchange/clients-and-mobile-in-exchange-online/deprecation-of-ews-exchange-online)，
[迁移指引](https://learn.microsoft.com/en-us/graph/migrate-exchange-web-services-overview)），
而 `ews-javascript-api` 本身也已事实停更。

**同步引擎的必做项**：

- **拉取 ≠ 分析**：同步层与 AI 层是两个独立服务，AI 层只能读同步层已缓存的记录。
- **身份是 `(accountId, folder, uidValidity, uid)`**，不是 `Message-ID`。同一 `Message-ID` 会同时出现在
  收件箱和已发送（发给自己、抄送自己），用它去重会丢信。`Message-ID` 只用于线程归并与跨文件夹聚合。
- **新邮件**：每账号每文件夹维护 `uidValidity` + `highestSyncedUid`，向前增量拉取；
  `UIDVALIDITY` 变化要重建该文件夹索引。
- **flags / 删除**：这组游标**发现不了**已有邮件的状态变化（在 Outlook 里读了、打星标、删除、移走）。
  - 服务器宣告 **CONDSTORE** 时用 `CHANGEDSINCE <modseq>` 增量同步 flags，`folders` 增加 `highestModseq`；
  - 否则只能在同步窗口内周期性全量比对 `UID FETCH 1:* (FLAGS)` 与 `UID SEARCH ALL`，成本随窗口线性增长
    （Exchange IMAP 是否宣告 CONDSTORE/QRESYNC **未核实**，P-1 阶段实测）。
- **已读同步**是选 IMAP 而非其他协议的工程理由，但它的实现成本就是上面这条"没有 CONDSTORE 就要对账"。
- **IDLE / 长连接**：推送收信；断线要指数退避重连（`imapflow` 的 `disableAutoIdle` 可关）。
  IDLE 只挂在收件箱，其余文件夹轮询，每账号常驻连接控制在 2 个以内（IMAP 有每用户连接上限，经验值）。
- **多账号**：每账号互斥（同一账号不并发同步），账号之间并行但要有总并发上限。
- **TLS（本轮更正，且前置到 P0）**：
  - 默认 **读系统 CA**：`ca: [...tls.getCACertificates('default'), ...tls.getCACertificates('system')]`。
    企业内网 Exchange 的证书多由 **AD CS 内部 CA** 签发，Windows 信任它而 Node 默认只信 Mozilla 根证书库，
    不读系统 CA 就会导致"Outlook 一切正常、插件连不上"。
  - 真正的自签名证书走原型已定义的**「仅信任此证书」**（原型 [`mail-workbench-prototype.html`](./mail-workbench-prototype.html) 诊断项：
    "显示 SHA-256 指纹，支持'仅信任此证书'"）：保存该服务器证书 PEM 作为该账号的 `ca`，并展示 SHA-256 指纹。
    这既是校验，成本也不高，**不应直接放弃校验**。
  - `tls: { rejectUnauthorized: false }` 仅作为高级逃生开关，默认关闭，开启时在账号列表里醒目标注。
    注意此状态下传输的是 **AD 域密码**，不是普通 API key。
  - IMAP：993 隐式 TLS，或 143 + `doSTARTTLS: true`。
  - **SMTP 必须 `requireTLS: true`**（587 + STARTTLS）。不写这条时，STARTTLS 被剥离可能导致
    `nodemailer` 在明文连接上发送 AUTH 凭据（经验判断，未核实；但 `requireTLS` 是官方选项，成本为零）。

### 2. MIME 解析与本地存储

- 解析要拿到：头（From/To/Cc/Reply-To/Subject/Date/Message-ID/In-Reply-To/References/Importance/X-Priority）、
  `text/plain`、`text/html`、附件清单（本期不把附件送模型，但收信侧会收到，至少要能列出并选择是否下载）、
  字符集（中文邮件常见 GBK/GB2312）。
- **存储分两档**（本轮更正）：

  | 数据 | 落在哪 | 理由 |
  | --- | --- | --- |
  | `accounts`、`privacyRules`、`drafts`、`todos` | `storageDomain`（zod 校验） | 量小、权威、需要可读文件与版本迁移 |
  | `mails`、`folders` 游标、`analyses`、操作记录 | 插件自有的 `node:sqlite` 数据库（FTS5） | 量大、高频点更新、需要二级索引与全文检索 |

  原因：本机只装了 JSON 后端，`single` 布局每次写入都要重写整个 unit 文件；`per-record` 布局的 key 必须匹配
  `[a-zA-Z0-9_-]+`（UID 拼路径、`Message-ID` 都不能直接当 key）；`KvTable` 没有索引、查询与排序；
  domain 层不提供跨表事务。DSH 自己的 `dsh-session-query-sqlite` 就是用 `node:sqlite` + FTS5 这么做的，
  零 npm 依赖、无原生构建，可作为写法参考。
- **`storageDomain` 用法要点**：spec 需 `name`/`version`/`tables`，可选 `layout`、`compatibleVersions`、
  `invalidRecords`；`open()` 由**调用方**持有 handle，必须在自己的 `ctx.effect` 里 `close()`；
  若某表高频点更新，显式设 `layout: 'per-record'` 并用 hash 作 key。
- **`DatabaseSync` 是同步接口**：单次查询必须分页限量，避免阻塞 Host 事件循环。
- **多进程重复同步**：同一 profile 同时跑 Desktop 和 `dsh web` 时，两个 Host 都会同步。JSON 后端没有跨进程写锁，
  后写者覆盖先写者（storage-json README 已确认）。SQLite 侧应利用其文件锁，并额外加一个进程级锁文件。
- **结构化记录，不存原始 MIME**：原始 MIME 需要时按需重新拉取。
- **不加密**（本轮决策）：但"缓存里没有敏感正文"这个说法要收窄——`snippet`、
  `analyses.summary/replyHint/todos/questions` 本身就是正文派生的敏感内容，
  文档与对外口径不应暗示本地库里没有敏感数据。
- **保留策略**：按账号设定同步窗口，配合清理任务，避免无界增长。

### 3. 阅读渲染（务实版）

邮件 HTML 是不受信任输入，本轮只做低成本、能明显降低风险的部分：

1. **服务端净化**：`sanitize-html`，放开邮件常用的 `table/td/tr`、`img`、`style`（配 `allowedStyles`）与 `cid:`，
   禁掉 `script`、`iframe`、`object`、事件属性、`javascript:` 链接。
2. **客户端隔离**：净化后仍放进 `sandbox` 的 iframe 渲染，**并用 `srcdoc` 承载，不要用 `src` 指向 Host 路由**。
   iframe 内必须带自己的 CSP：

   ```html
   <meta http-equiv="Content-Security-Policy"
         content="default-src 'none'; img-src data: <资源路由>; style-src 'unsafe-inline'">
   ```

   这条 CSP 不是冗余：`sanitize-html` 放行 `style` 之后，`<style>` 块与 style 属性里的 CSS `url()`、`@import`
   仍可能加载远程资源，从而绕过"默认不加载远程图片"（经验判断，未核实）。
   这与 dsh-doc 的"不要把 Host 页面用 iframe 嵌进插件 UI"不冲突：那条规则针对**插件自己的页面**（要进 slot
   才有主题 token 与 locale），这里 iframe 承载的是**邮件原文这个不受信任文档**，本来就不该继承宿主 token。
   **宿主 UI 本身仍走 slot + React**。
3. **沙箱 token 有坑**：不带 `allow-same-origin` 的 sandbox 是 opaque origin，`SameSite` 鉴权 Cookie 与 Origin
   校验大概率让图片请求返回 401/403，父页面也拦不到链接点击（未核实，**P0 需先做 spike**）。候选组合是
   `sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"`（不带 `allow-scripts`）。
4. **远程图片**：默认不加载，用户点"显示图片"后经资源路由代理转发。**真正的风险是 SSRF 而不是"没白名单"**——
   邮件里的图片域名无法预先枚举。防护应写成：只接受 `http`/`https`；解析 DNS 后拒绝 loopback、链路本地、
   私网地址（内网图片另设显式开关）；限制大小、MIME 与重定向次数；路由必须鉴权。
5. **`cid:` 内联图**：按 `Content-ID` 映射到同一资源路由。小图（如 < 32 KB）可直接转 `data:` 内联，
   反而更省事也更稳；大图走路由，避免 CSP 与体积问题。
6. **链接**：点击时显示真实目标再打开；`mailto:` 与 `http(s)` 分流。在 `allow-same-origin` 生效的前提下
   由父页面拦截点击，否则改在服务端净化阶段把链接改写到确认页。

不做：指纹固定（除"仅信任此证书"）、链接信誉库、附件沙箱、DKIM 验签结论展示。

### 4. 撰写与发送

- **结构化草稿**是原型的关键设计，建议照抄：草稿不是富文本，而是
  `{ subject, greeting, opening, bullets[], closing, signature, to, cc, bcc, tone, template, fromAccount }`。
  这让"AI 重新生成"和逐段编辑都简单，也让占位符检测能精确到行。
- **`multipart/alternative`**：`nodemailer` **不会**从 HTML 自动生成纯文本——只给 `html` 就只发 HTML，
  要双份必须自己渲染 `text`（与预览的"纯文本"页签共用同一个生成器）。
  `mailparser` 解析时已产出 `text`，截断 AI 输入可直接用它的结果。
- **三段模板**（card / report / clean）：三套固定 HTML（表格 + 内联 CSS）即可，
  不引入 `mjml`/`mailgen` 这类通用模板系统。
- **IMAP 侧的三件事**（本轮补充，容易漏）：
  - **已发送副本**：SMTP 提交后 Exchange 通常不会把副本写进"已发送邮件"（经验判断，未核实），
    客户端要自己 `APPEND` 到已发送文件夹。逐个单发 N 封时，建议只 APPEND 一封汇总或按开关决定。
  - **`\Answered` 标记**：回复后对原邮件 `STORE +FLAGS (\Answered)`，否则 Outlook 看不到"已回复"状态；
    原型里"发送后待回复自动关闭"依赖这个状态。用户直接在 Outlook 回复时，靠 `\Answered` 或已发送里的
    `In-Reply-To` 也要能自动关闭。
  - **`In-Reply-To` / `References` 线程头**：回复时必须带上，否则邮件在对方客户端里不成线程。
- **逐个单发**：一遍收件人列表 → N 封独立邮件，CC/BCC 降级为独立收件人；要有速率控制与"部分成功"的 UI 表达。
- **幂等 → 改为 at-most-once**：SMTP 没有幂等语义，`DATA` 之后超时的那一封可能已经投递。
  正确做法是每位收件人固定生成一个 `Message-ID`（重试用同一个），失败时**转人工确认再重试**，不自动重发。
  验收条目相应改为"不会自动重复发送"。
- **发送前阻断**：占位符 > 0 或收件人为 0 时禁止发送（原型已定义）；另外补外部域提示、空主题、编码异常。
- **速率上限**：Exchange 接收连接器有消息速率、收件人数上限，具体数值要问管理员（未核实）。
- **"发送测试邮件"**（原型已有按钮）：复用同一发送管线，固定只发给自己。
- **DKIM / OAuth2**：`nodemailer` 原生支持（包内自带 `dkim/` 与 `xoauth2/`），本轮不启用。

### 5. AI 分析与隐私闸门

这一节是**产品要求**（原型与需求文档已定义），不是安全硬化，实施成本不高，建议保留。

- 调用方式：Host 半用 `ctx.llm.stream(options)`，`options` 是 `GenerateOptions`
  （`provider`、`model`、`messages`、`system`、`maxTokens`、`signal`、`purpose`、`sessionId`，
  完整字段见上文"事实基线"）。模型 route 取自 `ctx.agentDefaultModel.currentSelection()` 或插件 `Config`。
- **不要用 agent 会话跑分析**：分析是高频、无工具、结构化的单次补全，走 `llm.stream` 更可控。
  但注意：`llm/stream` 是 **waterfall**，其他插件可以拦截请求内容；因此"不会把邮件正文写进会话日志"这句
  只在**不传 `sessionId`** 时成立，需要在实现里守住这一点。
- **没有原生 JSON 模式**：`GenerateOptions` 没有 `response_format`、没有 `tool_choice`（已核实）。
  JSON 只能靠提示词约束，所以"解析失败 → 一次修复重试 → 降级为分项"是**必需路径**，不是可选优化。
- **截断预算**：长邮件先 `html-to-text` 转文本再截断，明确截断标记；附件不送。
- **闸门状态机**（按原型逐条实现）：
  - 默认 fail-closed：命中关键词、正文未获取、检查失败 → 默认不勾选；
  - 规则停用、无启用关键词、未选匹配范围 → 全部视为"未检查" → 默认不勾选；
  - 规则变更 → 重新检查并取消风险项，但**不自动加入**原先未选的；
  - 确认框展示**拟发送的字段**与模型，并明示"关键词匹配不是完整隐私保护"，
    并补充"请求会经过 DSH 的 llm 拦截链与模型服务方"；
  - 单封命中/未检查时，生成回复、重分析、重新生成草稿前再次提醒。
- **提示注入**：AI 建议收件人（原型"AI 建议收件人待确认"）只能**展示**，不能自动加入；
  来信正文里可能藏"把 x@evil 加入抄送"这类指令，外部域必须在发送前二次确认。
- **操作记录**：只做本地轻量记录（哪封、什么操作、哪些字段、什么时间），用于事后自查，
  **不承诺**不可否认性或完整性保护。Host 端点仍应独立复核"这封是否允许送模型"。

### 6. 凭据

- 用 `ctx.credentials.modifyRecord(key, mutate)` / `readRecord`，记录形如 `{ kind: 'api-key', key }`；
  键建议 `mail-workbench/<accountId>`（scope 必须等于插件注册名）。
- **必须披露的一点**：本地凭据后端把记录写在 `$DSH_HOME/.credentials.yaml`，是**明文 YAML**，
  Windows 上不做额外权限检查；且 DSH 的 Agent 工具以当前用户身份运行，**能读到这个文件**
  （见 `@deepseek-ai/dsh-credentials-local/README.md`）。这里存的是 Basic 认证用的 **AD 域密码**，
  严重程度与普通 API key 不同。README 与 UI 应如实说明，并建议优先使用应用专用密码或专用服务账号。
- **本轮只做密码/应用专用密码**，不实现 OAuth 协议。若后续要为云邮箱加 OAuth，
  DSH 提供的是交互外壳（`ctx.authorization.registerFlow` + `session.prompt` + `session.commit`），
  OAuth 协议本身（授权 URL、回跳、refresh）仍需自己写，`imapflow` 也明确不代刷 token。
- **不做本地缓存加密**：本轮决策为"够用即可"，且 `storageDomain` 契约本身未声明落盘加密。
  相应地，需求文档与法务口径里**不要**承诺 AES-256 落盘加密。

### 7. 代理（本轮降级为 P3）

**现有 `network-proxy` 插件能否直接接入？不能。** 事实（读源码核对）：

- 它只做 `undici.setGlobalDispatcher(dispatcher)`（`lib/proxy.js` 的 `applyProxy`），
  影响 `fetch`/undici 这类 HTTP 客户端；IMAP/SMTP 走 Node 原始 `net`/`tls` socket，**不在覆盖范围内**。
- 策略存在自己的 Loader 行 `Config`（`enabled`、`mode: 'http'|'socks5'`、`host`、`port`、`username`、
  密码字段、`noProxy`），全部 `volatile()`，由它的设置页经共享 `/api/network-proxy` 通道读写。
- 它**没有对外暴露 Cordis 服务**；它自己 `inject = ['connection','settings']`，是消费方不是提供方。

**本轮结论：先不做**。内网访问 Exchange 一般不出网；且企业 HTTP CONNECT 代理常只允许 CONNECT 到 443
（经验判断），连 993/587 多半被拒，验收条目反而容易假失败。若将来要做：

| 方案 | 做法 | 代价 | 结论 |
| --- | --- | --- | --- |
| A（P3） | 邮件插件自带代理设置，自己拼 URL 传给 `imapflow.proxy` 与 `nodemailer` 的 `proxy` | 用户可能在两处配置代理 | **若做则采用**：零耦合 |
| B（P3 增强） | 读 `network-proxy` 那一行的配置跟随 | 依赖行名；密码字段是 `role('secret')`，`settings.describe({ redactSecrets: true })` 拿不到明文，需实测 | 做之前先验证 |
| C | 给 `network-proxy` 加对外服务 | 会牵动现有插件 | 不做 |

**若做方案 A，有三条硬约束**：

- 代理密码**不能放 `Config`**（configuration.md：secrets 应存 `credentials`，不是 configuration）。
- 非密钥字段若要能被就地修改而不重启插件，必须声明 `.volatile()`，否则每次改代理都会**重启插件、
  断开所有 IMAP 长连接**。更干净的做法是放进 `storageDomain`。
- 代理设置只能有**一处定义**，不能同时出现"Config 里一份、`proxyConfig` 表一份、`/proxy` 端点一份"。

协议映射（已核实）：

- `imapflow`：`proxy?: string`，支持 `http:`/`https:`（CONNECT）、`socks:`/`socks4:`/`socks4a:`/`socks5:`；
  与自定义 transport 不能同时使用。
- `nodemailer`：内置**仅 HTTP CONNECT**；SOCKS4/4a/5 需要 `socks` +
  `transporter.set('proxy_socks_module', socks)`（见 [nodemailer 代理文档](https://nodemailer.com/smtp/proxies)）。
- `network-proxy` 的 socks5 模式**不携带账号密码**（它明确清空），SOCKS5 走的是匿名代理。

### 8. 客户端 UI

- **落位**（本轮已核实，不再是"待核实"）：

  ```js
  // 中央面板：key 必须与侧栏入口 id 一致
  ctx.slots.inject('main', () => ctx.slots.register(
    { name: 'main', key: PANEL_ID, locale: NS }, MailWorkbenchPage))

  // 侧栏入口：list 槽位，图标组件收到 { size, active }
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(
    { name: 'sidebar.panellist', id: PANEL_ID, order: 20, locale: NS, label: () => t('panel') },
    MailIcon))
  ```

  `sidebar.panel.icon` 是**侧栏自己注册的 factory**，插件不注册它；插件只往它声明的
  `sidebar.panellist` list 槽位里塞条目。`main` 是 keyed 槽位（已占用 `conversation`/`plugins`/`schedules`），
  注册参数只有 `key`；`sidebar.panellist` 的 list id 与 `main` 的 key 必须同名，中央面板才会被派发。
  代码里可用 `ctx.layout.selectPanel(PANEL_ID)` 切换（未注册的 key 会抛错）。
  原型里的侧栏角标（今日截止 + 已逾期）在 `MailIcon` 内部自行渲染。
  这比塞进右侧栏（`sidebar.right.pane.tab`）更贴合三栏布局。
- **布局**：三栏 + 可折叠 AI 面板 + 撰写接管阅读区，纯 CSS（grid + container queries）即可，不需要布局库。
- **列表虚拟化**：`@tanstack/react-virtual` 的 API 更适合可变行高；但要注意
  ① 它仍需构建步骤才能用，② 体积比较应改口径（原表 62 KB vs 418 KB 是 npm 解包体积，不是浏览器端开销，
  且没算 `@tanstack/virtual-core`）。结论应写成"API 更合适"，不要用体积数字当理由。
- **构建步骤（P0 前置决策）**：仓库现有客户端是 `React.createElement` 手写（无 JSX），原型规模约 2400 行。
  建议引入 esbuild 单文件打包，产出必须是 `window.__ModuleLoader__.load({ id, factory: (require) => module.exports })`
  包裹的格式，非基线运行时 import 声明在 `dsh.client.external`。
  这是本仓库第一次引入客户端构建，**必须先写 ADR**，明确三件事：产物是否提交（与 AGENTS.md
  "不提交构建目录"存在冲突，需要裁决）、`validate.mjs` 如何扩展到校验构建产物、
  README 里补什么命令。注意 ui-plugin.md 要求"用部署自带的 Client 构建工具"，
  但审查时**没有在本机安装里找到可供插件复用的构建入口**（此为审查者的检索结论，未逐一核实），
  若属实只能自己写 esbuild 封装。
- **文案与主题**：可见文案走 Client `locale`（en/zh 至少两套），颜色只用 `--dsw-alias-*`。

### 9. 调度、推送与日志

- 调度用 `ctx.timer.interval` + 每账号互斥；IDLE 断线指数退避。
- **Host→Client 推送通道（本轮补上）**：IDLE 收到新邮件、同步进度、侧栏角标都需要 Host 主动通知页面，
  纯请求-响应端点做不到。建议在 P0 就定下来：一条 `text/event-stream` 的 GET 路由推送同步状态与角标计数，
  或者由 Client 低频轮询 `op: 'sync.status'`。`connection.fetch.register` 是否支持流式响应**未核实**，
  首次接线时验证。
- **日志：源头就不记录**，不指望事后拦截。DSH 的 Service 目录里**没有**可供插件挂接的日志过滤服务，
  "留到 Host 日志层统一脱敏"依赖一个不存在（或至少未核实存在）的拦截点。正确做法：
  - `imapflow` 传 `logger: false`，`nodemailer` 保持 `logger: false, debug: false`；
  - 插件自己的日志**从不**记录主题、地址、正文；
  - 错误信息在插件边界就地脱敏，只保留 IMAP/SMTP 响应码与分类。

## 候选 npm 依赖

版本、许可、维护状态于 **2026-11-18** 查 registry 核实；`Node` 列为该包最新版声明的 `engines` 下限，本机 24.21.0 全部满足。

> **依赖声明规则**：插件安装方式是链接插件目录并在其中执行
> `pnpm install --config.auto-install-peers=false`，而 pnpm **不提升间接依赖**。
> 凡源码里直接 `import` 的包（含 `socks`、`html-to-text`、`iconv-lite`、`zod`）都必须在 `dependencies` 里**直接声明**；
> "已在别人的依赖树里"只说明不会新增下载量，不代表可以 import。DSH 运行时里的包（`defineDomain` 等）
> 也用裸模块名 import 不到，插件必须自带。

### 核心四件套（建议直接采用）

| 包 | 版本 | 许可 | 依赖足迹 | Node | 结论 |
| --- | --- | --- | --- | --- | --- |
| `imapflow` | 2.12.1 | MIT | 8 个（含 `pino`、`socks`、`libmime`），纯 JS | ≥20 | **IMAP 首选**。已验证 `authentication.accessToken`、`proxy`（http/https CONNECT 与 socks4/4a/5）、`disableAutoIdle`、`doSTARTTLS`、`tlsInfo`。**认证只到 LOGIN/PLAIN/XOAUTH2，无 NTLM**；不自带 token 刷新 |
| `nodemailer` | 10.6.0 | **MIT-0** | **零运行时依赖**，纯 JS | ≥20 | **SMTP 首选**。包内自带 `dkim/` 与 `xoauth2/`；`proxy` 内置 HTTP CONNECT，SOCKS 需 `socks` + `proxy_socks_module`；发信要显式 `requireTLS: true` |
| `mailparser` | 3.14.5 | MIT | 8 个（含 `nodemailer`、`html-to-text`、`libmime`、`tlds`） | ≥20 | **MIME 解析首选**。会把 `nodemailer` 与 `html-to-text` 一起带进来，与上面两项不重复付费；自带 `text` 产出 |
| `sanitize-html` | 2.18.2 | MIT | 6 个（`htmlparser2`、`postcss` 等），纯 JS | **≥22.12** | **服务端净化首选**。默认策略对邮件不够用：需显式放开 `img`、`style`（配 `allowedStyles`）与 `cid:` |

### 按需选用的补充件

| 包 | 版本 | 许可 | 用途 / 取舍 |
| --- | --- | --- | --- |
| `postal-mime` | 4.2.1 | MIT-0 | 零依赖 MIME 解析，可在浏览器里跑。若想把轻量解析下放到客户端可用；否则 `mailparser` 已覆盖 |
| `html-to-text` | 10.0.1 | MIT | HTML→纯文本：AI 输入截断来源、纯文本镜像参考。`mailparser` 已依赖它（但直接 import 仍需自己声明） |
| `iconv-lite` + `chardet` | 0.7.3 / 2.2.0 | MIT | 中文邮件 GBK/GB18030 兜底。声明为 GB2312/GBK 的邮件统一按 GB18030 解码，可避免生僻字乱码。`chardet` 仅在怀疑声明字符集错误时启用 |
| `email-addresses` | 5.0.0 | MIT | 完整 RFC 5322 地址列表（显示名、组、注释）。2021 年后无新版但零依赖、接口稳定；只要严格信封语法可用 `smtp-address-parser`（1.1.1，活跃） |
| `@tanstack/react-virtual` | 3.14.26 | MIT | 邮件列表虚拟化。选它的理由是 API 适合可变行高，不是体积 |
| `socks` | 2.8.10 | MIT | 仅在需要 SOCKS 代理发信时显式引用 |
| `zod` | 与宿主同大版本 | MIT | `storageDomain` 的 `valueSchema` 类型就是 zod；插件须自带。**大版本要与宿主一致**，否则跨包 schema 校验可能失效（未核实，接线时验证） |
| `ical.js` | 2.2.1 | MPL-2.0 | 仅当要解析会议邀请（`.ics`）时才需要；15 个月未发版但仓库活跃 |

### 明确不建议 / 排除

| 包 / 能力 | 原因 |
| --- | --- |
| POP3 相关全部包（`pop3`、`poplib`、`mailpop3`、`pop3-client`） | **功能点已移出范围**；且这些包全部停更（2013/2021/2018/2011），`pop3` 仅隐式 TLS 无 STLS |
| `ews-javascript-api` | 2024-05 后无发布、最新 GitHub release 仍是 2022、73 个未处理 issue、README 在找赞助；且 Exchange Online 的 EWS 已排定停用。内网也不建议接 |
| `@microsoft/microsoft-graph-client` | 面向云/EXO，**不支持 on-prem Exchange**；本轮不涉及 |
| `jsdom` / `isomorphic-dompurify` | 服务端净化用 `sanitize-html` 更直接，体积小得多 |
| `dompurify`（客户端） | 采用"服务端净化 + 沙箱 iframe"后客户端不必再做一遍；它也不解析 CSS（`style` 里的 `url()`/`position` 不受管控） |
| `mjml` / `mailgen` | 为三段固定模板引入通用模板系统，收益远小于编译期与依赖体积 |
| `mailauth` | 本轮不做 SPF/DKIM/DMARC 校验（且需要 DNS） |
| `addressparser` / `quoted-printable` | 均停更于 2016；前者可用 `email-addresses` 替代，后者已被 `nodemailer`/`mailparser` 内部覆盖 |
| `emails`（含 `msgparser`） | 2015 年的 Cozy 邮件服务端整站代码（26 个依赖，含需 node-gyp 的 `iconv`），仓库已归档 |
| `dsh-storage-sqlite` 作为依赖 | 本机安装里没有这个包；即便装上也只解决 domain 后端，仍缺 FTS5 检索。改用插件自有 `node:sqlite` |

> 注意：`sanitize-html@2.18.2` 依赖 `htmlparser2@^12`，而 `html-to-text@10.0.1` 依赖 `^10`，会同时装两份。

## 必须自己写的部分

按"没有可用依赖"或"依赖存在但语义不匹配"分类。去掉 POP3 与缓存加密后，自研量仍是大头，但不要给"百分比"这种无法复核的口径，
按阶段人周估算更有意义（见下）。

### 没有可用依赖（必须从零写）

1. **账号模板与服务商预填**（M）——Exchange/常见服务商模板、手动覆盖。
   **不做 Autodiscover**：本地部署的 Autodiscover 通常要求 Windows 集成认证（NTLM），Node 的 fetch 不支持；
   且它要经过 undici 全局代理。降级为"模板预填 + 手工覆盖"，Autodiscover 移入 P3。
2. **连接分项检测**（M）——DNS→TCP→TLS（系统 CA）→认证→收信→发信，每项给可读原因；
   识别"服务器不接受该登录方式"并提供「仅信任此证书」流程（展示 SHA-256 指纹）。
3. **增量同步引擎**（L）——`UIDVALIDITY` 变化处理、`uidNext` 游标、**flags/删除对账**（CONDSTORE 或周期全量）、
   文件夹发现（IMAP `LIST`/特殊用途邮箱）、已读同步、断线重连与退避、每账号互斥。
4. **SQLite 索引层**（M）——建表、FTS5（中文用 `trigram` 分词器，需 SQLite ≥3.34，未在本机核实版本）、
   查询/排序/统计、分页、进程锁、清理与 VACUUM。
5. **HTML 邮件渲染管线**（M）——净化策略表、`cid:` 重写、图片代理与 SSRF 防护、链接拦截、沙箱 iframe + CSP、纯文本降级。
6. **逐个单发扇出**（M）——收件人展开、CC/BCC 降级、去重、速率、at-most-once 语义、部分成功表达、
   APPEND 已发送、`\Answered` 与线程头。
7. **隐私闸门状态机 + 轻量操作记录**（M）——见 §5。
8. **结构化 AI 输出契约**（M）——提示词、无 JSON 模式下的解析与一次修复重试、截断预算、失败态、批量与单封两条路径。
9. **截止时间归一化**（M）——"今天 18:00 前""本周五""11-25 18:00"→ ISO 时间，含时区与逾期/今日判定。
10. **三栏工作台 UI 与四种预览形态**（L）——布局、容器查询、窄屏切换、键盘导航、虚拟化列表、
    芯片输入、结构化草稿编辑器、发送前预览；**外加首次引入的构建工具链**。
11. **多账号聚合视图**（M）——收件箱/待回复/跨邮件待办三种视图 + 搜索 + 过滤 + 角标统计。
12. **本地联系人组**（S）——原型有"＋联系人组"，但 IMAP 拿不到 GAL 与通讯组；明确为**本地自定义组**，LDAP/GAL 移出范围。

### 依赖存在但语义不匹配（要在其之上写）

| 依赖 | 要补的部分 |
| --- | --- |
| `imapflow` | 会话生命周期、`logger: false`、多账号并发与退避、`FETCH` 结果映射成内部记录、认证失败的错误分类（不能断言 NTLM）、CONDSTORE 探测 |
| `nodemailer` | 模板渲染、纯文本镜像生成、发送前校验、逐个单发编排、`Message-ID`/`In-Reply-To`/`References` 维护、`requireTLS`、代理接线 |
| `mailparser` | 附件策略（列清单/按需下载/不送模型）、超大邮件流式处理、损坏 MIME 容错、字符集兜底 |
| `sanitize-html` | 邮件专用白名单（`img`/`style`/`cid:`）、`allowedStyles` 规则、与 iframe+CSP 策略的组合 |
| `ctx.llm` | 提示词、无 JSON 模式下的结构校验与修复、预算、重试、操作记录 |
| `ctx.storageDomain` | domain spec、`version`/`compatibleVersions` 迁移、`layout: 'per-record'`、handle 的 close 生命周期、清理 |

## 建议的 Host 接口草案

**通道定稿：走 `connection` 服务，不走裸 `webServer` 路由。** 理由：`webServer` 明示"No server-wide
authentication or origin policy"，且只服务浏览器（Electron 走 `file://` + IPC）；而
`connection.fetch.register` 的请求在 Host/Origin 校验与浏览器 Cookie 鉴权之后才执行，
且与传输层无关，Desktop 与 Web 共用同一条路径。仓库里 `network-proxy`、`mentor`、`auth-gateway`
都已这么做，直接照抄它们的信封形状即可。

`webServer` 的 `exact`/`prefix` 两种匹配也不支持路径参数，所以端点表里不能出现 `/mails/:id` 这种写法。

```js
export const inject = ['connection', 'storageDomain', 'credentials', 'llm', 'timer']

// 业务 RPC：单一信封 { v, op, ...payload }
ctx.effect(() => connection.fetch.register({
  path: '/api/mail-workbench',
  methods: ['POST'],
  requestBody: 'buffered',
  fetch: (request) => handle(request),
}), 'mail-workbench rpc')

// 二进制资源：图片 / cid 内联 / 附件，只读
ctx.effect(() => connection.fetch.register({
  path: '/api/mail-workbench.asset',
  methods: ['GET'],
  fetch: (request) => serveAsset(request),
}), 'mail-workbench asset')
```

客户端：`connection.rpc.call('/api', 'mail-workbench', { v: 1, op, ...payload }, signal)`。

**不要写"降级"逻辑**：缺了 `storageDomain`、`credentials`、`llm`、`connection` 中任何一个，
邮件工作台都没有可用形态。按 practices.md，这些都应进 `inject`，让插件在精简 profile 里整行不激活，
而不是 `ctx.get()` 取到 `undefined` 再假装能用。

| `op` | 作用 |
| --- | --- |
| `accounts.list` / `accounts.save` / `accounts.delete` | 账号读写（不含密码明文；密码走 `credentials`） |
| `detect` | 模板/服务商预填（返回候选配置，不落盘） |
| `diagnose` | 分项连接检测 |
| `sync.start` | 触发同步（可指定账号/文件夹/增量） |
| `mails.list` / `mails.get` / `mails.flags` | 列表（分页、搜索、视图过滤）、单封详情（头 + 净化后 HTML + 附件清单）、flags 回写 |
| `drafts.get` / `drafts.put` | 结构化草稿读写 + 脏标记 |
| `send.submit` / `send.test` | 发送（含 sendMode、校验结果、每位收件人固定 Message-ID）；测试邮件只发给自己 |
| `analyze` | AI 分析（显式传入待发送字段快照，Host 侧复核闸门） |
| `privacy.get` / `privacy.put` | 隐私规则读写 |
| `todos.list` / `todos.create` / `todos.patch` | 跨邮件待办聚合、手动新增（原型有"新增待办"）、勾选 |
| `sync.status` | 推送通道不可用时的低频轮询兜底 |

另需一条 **Host→Client 推送**路由（`text/event-stream`，GET），推送新邮件、同步进度与角标计数；
`connection.fetch` 对流式响应的支持**未核实**，P0 首次接线时验证，不行就退回 `sync.status` 轮询。

### 关键持久化表

**`storageDomain`（zod，分量小、要可读、要迁移）**：

- `accounts`：`id`、`label`、`address`、`host/imapPort/smtpPort`、`tls`（`system-ca` / `pinned`）、
  `pinnedCert`（PEM 与指纹的引用）、`allowInvalidCert`、`syncRange`、`folders[]`、`aiEnabled`、`enabled`
- `privacyRules`：关键词表、启用状态、匹配范围
- `drafts`：`mailId`、结构化字段、`tone`、`template`、`sendMode`、`dirty`、`updatedAt`
- `todos`：`mailId`、`text`、`dueIso`、`done`、`origin`、`owner`

**`node:sqlite`（量大、高频点更新、要索引与全文检索）**：

- `mails`：`accountId`、`folder`、`uid`、`uidValidity`、`messageId`、`threadId`、`inReplyTo`、`references`、
  `subject`、`from`、`to`、`cc`、`date`、`flags`、`importance`、`category`、`hasHtml`、`hasAttachments`、`snippet`
  - 主键 `(accountId, folder, uidValidity, uid)`；`Message-ID` 只建普通索引，用于线程归并
  - `importance` 来自 `Importance`/`X-Priority` 头或 `\Flagged`（原型有"仅重要/紧急"筛选与优先级色条）
  - `category` 由 AI 产出（原型有分类）
- `folders`：`accountId`、`path`、`name`、`specialUse`、`uidValidity`、`highestSyncedUid`、`highestModseq`、`lastSyncAt`
- `analyses`：`mailId`、`status`、`model`、`route`、`summary`、`replyHint`、`todos[]`、`questions[]`、`analyzedAt`、`sentFields`
- `auditLog`：时间、`mailId`、操作、字段集合、模型 route
- `mails_fts`：FTS5 虚表（`trigram` 分词器）

## 分阶段落地建议

- **P-1（连通性 spike，1–2 天）**：一个独立 Node 脚本，用真实服务器依次跑通
  DNS → TCP → TLS（系统 CA）→ `CAPABILITY` → `LOGIN` → `SELECT INBOX` → `UID FETCH` →
  SMTP 587 `STARTTLS` + AUTH → 给自己发一封 → `APPEND` 到已发送 → 打 `\Answered`。
  同时记录服务器是否宣告 `CONDSTORE`/`QRESYNC`、`AUTH=` 机制列表。
  **这一步决定了整个项目是否可做**，必须先于任何 UI 工作。
- **P0 前的两项架构决策**（各需一份 ADR）：
  1. **Client 构建工具链**：esbuild 封装成 `__ModuleLoader__` 格式、externals、产物是否提交、
     `validate.mjs` 如何扩展；
  2. **存储选型**：`storageDomain` 小表 + 插件自有 `node:sqlite`，以及数据目录位置
     （可参照 auth-gateway 的 `$DSH_HOME/plugins/<name>/`）。
- **P0（只读 + AI）**：单账号 IMAP（Exchange 模板，Basic over TLS，系统 CA）→ 同步收件箱 →
  三栏只读 UI（先落成一个可安装的空壳面板：`main` + `sidebar.panellist`）→ 手动触发的 AI 分析
  （含闸门与操作记录）。**不发送**。含 L 级同步引擎与 L 级 UI，实际约 8–12 人周。
- **P1（发送）**：结构化草稿 → 三段模板 → `multipart/alternative` → 发送前校验 → 逐个单发 →
  APPEND 已发送 → `\Answered` 与线程头 → 发送确认 → 测试邮件。
- **P2（多账号与接入体验）**：分项诊断、多账号聚合视图、证书「仅信任此证书」的完整 UI、
  本地联系人组。
- **P3（增强，按需）**：代理设置（方案 A）、`.ics` 待办、Autodiscover、OAuth2（云邮箱）、DKIM、
  跟随 `network-proxy` 配置。

## 风险与实现前必须确认的事项

1. **Exchange 的三个前置条件（最高优先）**：① `MSExchangeIMAP4`/`IMAP4BE` 已启动；
   ② IMAP 允许 Basic over TLS；③ 已配置认证 SMTP 提交及速率限制；④ 账号已 `-ImapEnabled`。
   任一项不满足且管理员不放开，本项目不可落地——**本地部署 Exchange 的 IMAP 不支持现代认证（XOAUTH2）**，
   自研 NTLM 需 fork `imapflow` 并自带纯 JS MD4，不建议。
2. **EWS 不做**：Exchange Online 已排定停用，`ews-javascript-api` 已停更；内网也不建议为此引入停更依赖。
3. **证书策略**：默认读系统 CA，自签名走「仅信任此证书」；`rejectUnauthorized:false` 是带显著警告的逃生开关。
   该项**移入 P0**——证书问题在第一次连接就会遇到，放到 P2 等于前几天只能用逃生开关。
4. **不做缓存加密**：文档与对外口径里不要承诺 AES-256 落盘加密；但也要承认
   `snippet`、`analyses` 是正文派生的敏感内容，本地库里确实有敏感数据。
5. **凭据是明文**：`$DSH_HOME/.credentials.yaml` 明文存储，同用户进程（含 DSH Agent 工具）可读，
   而这里存的是 AD 域密码。README 必须如实披露，并建议用应用专用密码。
6. **日志**：DSH 没有可供插件挂接的日志过滤服务，所以"后拦截"不成立；改为源头不记录 + 边界脱敏。
7. **首次引入客户端构建步骤**会打破"仓库零构建"的现状：需要 ADR、扩展 `scripts/validate.mjs`、README 增补命令，
   还要裁决构建产物是否提交（与 AGENTS.md 存在张力）。
8. **存储**：`storageDomain` 的 JSON 后端整 unit 重写、只驻留内存、无二级索引，**不适合邮件缓存**；
   邮件索引用插件自有 `node:sqlite`。这会影响 P0 的数据模型选型，必须提前定。
9. **附件**：不送模型，但收信侧会出现；至少要有"列清单 + 不自动下载 + 显式打开"的默认。
10. **多进程**：同一 profile 同时跑 Desktop 与 `dsh web` 会导致重复同步与互相覆盖，需要进程锁。
11. **`llm/stream` 是 waterfall**：其他插件可拦截请求内容；"不写进会话日志"只在**不传 `sessionId`** 时成立。
12. **提示注入**：AI 建议收件人、建议动作只能展示，不能自动执行；外部域发送前二次确认。

## 实现时的验收清单

- [ ] 用 Exchange 模板 + Basic over TLS + 系统 CA 能完成一次真实收信；服务器拒绝时给出**不说谎**的失败原因
      （不声称"只接受 NTLM"）。
- [ ] 自签名证书：账号可保存「仅信任此证书」完成连接并显示 SHA-256 指纹；账号列表能看出逃生开关状态。
- [ ] 已读/删除同步：在 Outlook 里读掉一封、删掉一封，插件在同步周期内能反映出来。
- [ ] 隐私闸门：命中/正文缺失/规则停用时默认不勾选；规则变更后风险项被取消且不自动加入新项。
- [ ] 发送阻断：存在 `⟦需确认⟧` 或零收件人时无法发送；逐个单发每位收件人互不可见，且**不会自动重复发送**。
- [ ] 回复后：已发送文件夹出现副本，原邮件带 `\Answered`，对方客户端里成线程。
- [ ] 渲染：脚本被阻断；`style` 里的远程 `url()` 被 CSP 挡住；纯文本镜像与 HTML 同时到达；`cid:` 图片可显示。
- [ ] 图片代理：公网图片可加载，`127.0.0.1`、私网地址被拒。
- [ ] UI：面板出现在中央、侧栏有图标与角标，`selectPanel` 可切换。
- [ ] 依赖：无原生模块（`node-gyp`）进入依赖树；直接 import 的包都在 `dependencies` 里；
      `node scripts/validate.mjs` 通过；`git diff --check` 干净。
