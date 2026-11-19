# ADR-0004: 邮件工作台的存储二分

- 状态：**部分实施**（2026-11-18）——决策本身成立，但 `storageDomain` 这一半尚未接线，见「实施状态」
- 日期：2026-11-18
- 相关：ADR-0001、ADR-0003

## 背景

技术分析文档最初把邮件工作台的全部数据交给 `storageDomain`。核实本机安装后，这条路走不通：

- 本机只安装了 `dsh-storage-json`，**没有 SQLite 后端**；
- JSON 后端默认的 `single` 布局把整个 unit 写成一个文件，每次写入重写全文；
- `per-record` 布局要求 key 匹配 `[a-zA-Z0-9_-]+`，UID 拼路径与 `Message-ID` 都不能直接用；
- `KvTable` 只有 `get/put/delete/entries`，**没有索引、没有查询、没有排序**；
- domain 层不提供跨表事务。

而邮件索引恰好需要：按时间分页、按 flags 过滤、未读计数、中文子串检索、以及高频的 flags 点更新。

## 决策

按数据特征二分：

| 数据 | 落点 | 理由 |
| --- | --- | --- |
| `accounts`、`privacyRules`、`todos` | `storageDomain`（zod 校验） | 量小、权威、需要可读文件与版本迁移 |
| `mails`、`folders` 游标、`analyses`、`auditLog`、全文索引 | 插件自有的 `node:sqlite` 数据库 | 量大、高频点更新、需要二级索引与 FTS5 |

具体约束：

- 邮件身份是 `(accountId, folder, uidValidity, uid)`，不是 `Message-ID`——同一个 `Message-ID` 会同时出现在收件箱与已发送。`messageId` 只建普通索引，用于线程归并与跨文件夹聚合。
- 全文索引用 FTS5 的 `trigram` 分词器，因为中文没有词边界，`unicode61` 分不开。
- `DatabaseSync` 是同步接口，所有查询必须分页限量，禁止在请求路径上做无界扫描。
- 数据库文件在插件自己的数据目录；多个 Host 进程并发时依赖 SQLite 文件锁，另加进程锁文件（P0 尚未实现进程锁，属已知缺口）。

## 为什么不是别的方案

- **全部用 KV**：需要自己实现索引、分页与检索，等于在 KV 上重写一个数据库，且写入代价随邮件数线性增长。
- **全部用 SQLite**：账号与隐私规则体量极小，放进 `storageDomain` 能获得版本迁移与可读文件，没有理由放弃。
- **改用 `dsh-storage-sqlite`**：本机安装没有这个包；即便装上，它也只解决 domain 后端，仍然没有 FTS5 检索能力。

## 影响

- 插件引入一个本地数据库文件，需要自己的备份/清理语义；账号删除必须级联删除该账号的索引与 cursor。
- 读侧服务与写侧同步引擎都围绕同一个 store 接口，测试用 `:memory:` 建库，不碰磁盘。
- 引入 `node:sqlite` 意味着**不支持 Node < 22.5**。本仓库兼容窗口内的 Host 运行时（24.x）满足；若上游下调运行时版本，本 ADR 需要重新审议。

## 实施状态（2026-11-18）

二分中的 **SQLite 一半已实施**，**`storageDomain` 一半没有**：

| 决策项 | 状态 |
| --- | --- |
| `mails`/`folders`/`analyses`/`auditLog`/FTS5 走插件自有 `node:sqlite` | **已实施**，含索引、分页、`trigram` 全文检索 |
| 索引落在插件数据目录（`$DSH_HOME/plugins/mail-workbench/index.db`） | **已实施**（`lib/paths.js`），配置可用 `indexPath` 覆盖 |
| 账号删除级联删除索引 | **已实施**（`onDeleted` 钩子接 `store.deleteAccount`） |
| `accounts`/`privacyRules`/`todos` 走 `storageDomain` | **未实施**，改由 [ADR-0005](./0005-mail-workbench-records-persistence.md) 以插件自有文件替代 |

未实施的原因是环境限制而非设计变更：`storageDomain.open` 的 `DomainTableSpec` 要求 `valueSchema: ZodType`，
而插件无法 import DSH 运行时的 zod，目标环境又装不上自己的 zod（npm 出网被内部 CA 拦截、镜像版本落后）。
在没有 schema 的前提下调用 `open` 只会得到一个不校验的表，比不持久更糟。

**该缺口已由 [ADR-0005](./0005-mail-workbench-records-persistence.md) 关闭**：小记录改存插件自有 JSON 文件，
重启后仍在，损坏时移开留证而不是让 Host 起不来。邮件索引仍按本 ADR 落在 `index.db`。
