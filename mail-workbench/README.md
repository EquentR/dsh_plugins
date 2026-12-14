# @dsh-plugins/mail-workbench

在 DSH 的中央面板里读一个真实邮箱（IMAP），并让模型对被选中的邮件给出摘要、回复建议、待办与待答问题——**任何内容送去模型之前，先过一道默认拒绝的隐私闸门**。

本包是 **P0：只读 + AI**。它**不发送邮件、不撰写草稿、不写邮箱**（不 `APPEND`、不 `STORE`），也**不下载附件**。

## 它能做什么

- 一个 IMAP 账号接入：内网 Exchange 走模板预填 + 手工覆盖。
- 收件箱增量同步到本地索引（含已读与删除状态），邮件身份是 `(账号, 文件夹, UIDVALIDITY, UID)`。
- 按[原型](../docs/prototypes/mail-workbench-prototype.html)实现的工作台：顶栏（账号切换、搜索、同步）、左侧邮件/待办列表（分页 + 中文全文搜索 + 筛选菜单）、右侧阅读区、AI 行动条与 AI 抽屉。账号管理（含分步向导与连接检测）、隐私规则、送出确认、链接确认、删除确认都是独立弹框，结果与错误用 toast 提示。
- 撰写与发送不在范围内（见下），因此原型里的“生成回复 / 撰写 / 发送确认”没有实现。
- 邮件正文在**沙箱 iframe** 里渲染：脚本被阻断、远程图片默认不加载；点击“显示图片”后由面板经 RPC（`asset.fetch`，带 SSRF 检查）逐张取回并以 `data:` 内联，框内 CSP 只放行 `data:` 图片；链接先显示真实目标。
- 隐私闸门：命中关键词、正文未获取、规则停用的一律**默认不勾选**；确认框展示拟发送字段与模型；Host 侧独立复核。
- 顶栏“AI 模型”可为邮件分析单独选择服务商、模型与推理等级（保存在 `$DSH_HOME/plugins/mail-workbench/model.json`）；不设置时依次回退到 patch 里的 `provider`/`model`、DSH 默认模型。只影响本插件。
- 分析结果与操作记录留在本地；待办清单带截止时间归一化与逾期标注。
- 侧栏图标带角标（未读数 + 未完成待办数）。

## 它明确不做什么

POP3、EWS、Microsoft Graph、OAuth/现代认证、NTLM、Autodiscover、代理、附件下载、`.ics` 解析、DKIM/SPF 校验、缓存加密、发送与撰写。这些在技术分析文档里各有归属阶段。

## 安装

```powershell
dsh plugin --profile web add <本目录的绝对路径>
```

装完通常需要重启 `dsh web` 并刷新页面。

**本包的 patch 以 `enabled: true` 交付**：它没有可渲染的设置表单（见下方限制 7），因此"启用"只能靠这一行。
不想要它运行时，把插件列表里这一行停用即可，或把 `cordis.patch.yml` 里的 `enabled` 改回 `false`。

### 依赖

本包依赖 `imapflow`、`mailparser`、`sanitize-html`，必须**在本包目录内**安装（profile 以符号链接引用包目录，不会把依赖装进 profile）：

```powershell
cd mail-workbench
pnpm install --config.auto-install-peers=false
```

`--config.auto-install-peers=false` 必须显式传：否则 pnpm 会把 `peerDependencies` 里的 DSH 包当成待安装依赖，在插件目录里再拉一份约 580 MB 的 DSH。

依赖缺失时插件仍能加载，`diagnose` 会给出明确原因，而不是让整个 profile 启动失败。

### 出网需要代理时

本机验证时遇到的实际问题是：npm 出网被一个用内部 CA 签证书的代理拦截。两条路都可用过：

```powershell
# 有本地代理时（端口按实际填）
$env:HTTPS_PROXY='http://127.0.0.1:7897'
$env:HTTP_PROXY='http://127.0.0.1:7897'
$env:NO_PROXY='localhost,127.0.0.1,*.utpf.cn,*.ut.cn'
$env:NODE_OPTIONS='--use-system-ca'
pnpm install --config.auto-install-peers=false --registry https://registry.npmjs.org/
```

## 兼容性

- DSH `>=0.2.0-rc.2 <0.4`（本版本在 `0.2.2-rc.3`，Node 24.21.0 上开发与验证；Host/Client 接口已按 `0.3.0-rc.1` 运行时核对）。
- Host 服务：`connection`、`storageDomain`、`credentials`、`llm`、`timer`（声明为硬依赖，缺任一则整行不激活）。
- Client 槽位：`main`（keyed，面板 key `mail-workbench`）、`sidebar.panellist`（list，同 id 作为侧栏入口）。

## 限制（请如实理解）

1. **配置存在插件自己的文件里**：账号、隐私规则与待办分别落在
   `$DSH_HOME/plugins/mail-workbench/{accounts,privacy,todos}.json`，写入是原子发布；
   邮件索引是同一目录下的 `index.db`（SQLite）。两者不在同一个事务里，
   且多 Host 进程并发写同一 profile 时会互相覆盖（进程锁尚未实现）。详见
   [ADR-0005](../docs/adr/0005-mail-workbench-records-persistence.md)。
2. **凭据是明文**：密码保存在本机 DSH 凭据文件（`$DSH_HOME/.credentials.yaml`）中，该文件是明文 YAML，同用户的进程（包括 DSH 的 Agent 工具）都能读取。建议使用应用专用密码或专用服务账号，不要用交互式域密码。
3. **不做本地缓存加密**：本地 SQLite 索引里存着头信息、摘要片段与分析结果——这些本身就是正文派生的敏感内容。不要对外声称本插件提供落盘加密。
4. **不做完整隐私保护**：隐私闸门基于关键词匹配，它控制的是「是否把邮件内容送给模型」，不是数据防泄密系统，也无法阻止邮箱同步本身。
5. **证书**：默认读 Windows 系统信任库 + Node 内置根证书；自签名证书走「仅信任此证书」；「允许证书不受信任」是带显著标注的逃生开关，开启后在传输域密码。
6. **只读**：阅读、分析、待办勾选都不会改动服务器上的任何邮件。
7. **登录只说事实**：IMAP 协议无法区分「服务器拒绝 Basic 认证」与「密码错误」，因此失败文案不会声称「服务器只接受 NTLM」。
8. **内网图片默认被拒**：图片代理会先解析域名，解析到内网、回环或链路本地地址的一律拒绝（防 SSRF，
   邮件可以借此让 Host 去请求内网地址）。图片确实托管在内网（例如公司邮件系统）时，在 patch 行的
   `config` 里加 `allowPrivateImages: true` 并重启 Host。这会让任何邮件都能触发对内网地址的 GET 请求
   （只回传 `image/*`，且大小受 `maxImageBytes` 限制），只在信任邮件来源时开启。
9. **没有可渲染的设置表单**：本包没有导出 schemastery 的 `Config` schema。原因是 `@deepseek-ai/schemastery`
   在本包目录下解析不到（同一个 import 在 `network-proxy` 上却可以），而一个解析失败的 import 会让整行
   无法激活——那比"没有设置表单"严重得多。代价：插件的调参项只能改 `cordis.patch.yml`，
   Plugins 页面看不到字段。将来若确认该包在 profile 中可解析，应补回 `Config` 并删掉这段限制。

## 验证

仓库基础校验：

```powershell
node scripts/validate.mjs
git diff --check
```

本包测试（不需要网络、不需要真实邮箱，全部通过注入的假客户端执行）：

```powershell
cd mail-workbench
node --test
```

手工验收（需要真实环境，任何一条不通过都不应发布）：

1. 用 Exchange 模板 + Basic over TLS + 系统证书库完成一次真实收信。
2. 故意配错密码，确认失败文案不说谎（不声称 NTLM）。
3. 在 Outlook 里读掉一封、删掉一封，一个同步周期后确认插件里的状态跟着变。
4. 用一封带远程图片、内嵌图片、`<script>`、`javascript:` 链接的邮件，确认渲染与拦截行为。
5. 用一封命中关键词的邮件走完闸门：确认默认不勾选、确认框内容正确、取消确认不产生分析。
6. 重启 Host 后确认分析结果仍在（缓存生效），且角标计数正确。

### 一个已知的环境问题

若在本机 `pnpm install` 时报 `unable to verify the first certificate`，说明出网被内部 CA 签发的代理拦截。用系统信任库重试：

```powershell
node --use-system-ca <pnpm 脚本路径> install
```

若报 `No matching version found for nodemailer@10.6.0`，说明所用 npm 镜像落后于 `mailparser` 的需求，需要换一个同步较新的源。
