# 会话回收站 · `@local/session-trash`

状态（2026-11-27，v1.1.0）：**代码与单元自检通过（host 21/21、client 23/23、`node --check` ×2、`dump-locale --check`），宿主两条路由已在隔离真宿主里实测挂载并真实删文件；A1–A11 的 GUI 验收仍需用户在 DSH Web GUI 里完成。** 本版修掉了风控四轮审查报告的 P0-1/P0-2/P0-3、R1/R2/R3/R5、P0-A/P0-C/P1-D/N-R5/N-C 与 R4-1/R4-2：删工作区不再只删目录、目标本来不存在时不再报「已删除」、部分失败不再宣告「已删除 1 个工作区」、会话无法移入回收站时整组不删并说明原因、会话只删掉一半时按失败上报而不是按成功、白名单路径存在但不是预期类型（缓存槽是目录、名字带尾点/尾空格）时不再静默跳过并报成功；新增的会话名扫描只删精确同名项，`name` 与 `name.` 同时存在时不会一次删掉两个真实目录，两个 look-alike 但无精确匹配时整体拒绝并标 `ambiguous-name`；回收站面板与删除确认框改为同一套归属规则（`cwd` 等于或位于工作区路径之下），子目录里打开的会话不再掉进「未知工作区」；没有可注销接口时零请求并点名工作区；失败说明只出现一次，原始英文错误不再占据主句。

## 一句话结论

独立的 DSH Web 插件，提供「删除对话 → 进回收站」的可逆流程：会话右键「移入回收站」、工作区右键「删除工作区」、左栏「回收站」图标 + 主区回收站面板（分组、单条/批量恢复、彻底删除）。默认动作是归档（`archiveSession`，可逆）；**彻底删除**与**删除工作区（连磁盘文件）**都必须先输入规定告知原文（一个月内只需输入一次），再分别经两条宿主路由执行。

## 包结构

```
D:\Plugin\plugins\session-trash\
  package.json           # name @local/session-trash，type module，exports "."/"./client"/locale/icon
  cordis.patch.yml       # - insert: [{id: session-trash, name: '@local/session-trash'}]
  icon.svg
  lib\index.js           # 宿主：两条 destructive 路由 + 页面 token/allowedRoots 注入
  lib\client.js          # 客户端：右键入口、回收站面板、甲/乙确认弹窗、宿主调用
  scripts\dump-locale.js # 从 client.js 字典生成 locale/*.json（单一真相）
  locale\zh.json         # 插件 meta 显示信息（由脚本生成）
  locale\en.json
  README.md
```

## 功能与入口

| 入口 | 行为 | 是否可逆 |
|---|---|---|
| 会话列表行右键 → 「移入回收站」 | 确认后 `archiveSession(id, {stopActivity:true})`；若会话正在运行会先中断运行，随后提示结果 | 可逆（恢复） |
| 工作区行右键 → 「删除工作区」 | **独立弹窗（方案乙）**：⚠⚠ 此操作无法恢复且会删除磁盘文件；显示工作区名/磁盘路径/对话数；输入告知原文后先经宿主路由删除磁盘目录，成功后再注销注册 | 不可逆 |
| 左栏「回收站」图标（无角标） | 左键选中回收站面板；右键菜单：打开回收站 / 恢复全部 / 清空回收站 | — |
| 主区「回收站」面板 | 按会话 `cwd` 反查工作区分组（找不到→未分组）；单条右键 恢复/彻底删除；组头右键 恢复该组/彻底删除该组；顶部批量条 全选/恢复选中/彻底删除选中 | 恢复可逆 |

### 彻底删除对话（方案甲）

弹窗内容：红色警示 `⚠ 此操作无法恢复`、`删除范围：会话日志 + 投影缓存`、将删除的对话标题（最多 10 条，其余显示「…（还有 N 个）」）、蓝色可选中复制的告知原文（文字本身可直接选中/复制，不另放按钮）。

确认方式：输入框内必须逐字输入 **`本人已阅读并理解上述告知`**；输入框外只显示提醒 **（有效期一个月）**。比较时忽略空白与全角/半角括号差异，其他任何多余文字都不放行。输入正确后「彻底删除」才可点。确认成功后写入 `localStorage` 的 `session-trash:delete-ack` 时间戳，**30 天内**再次彻底删除无需重新输入；弹窗内提供「重新输入确认」可立刻作废这次记忆。

删除范围写入磁盘的只有两处白名单：

- `<dshHome>/sessions/<单层项目目录>/<sessionId>/`
- `<dshHome>/storages/session_projcache/sessions/<sessionId>.json`

结果按实汇报：`已彻底删除 X 个对话` / `已彻底删除 X 个，失败 Y 个：原因` / `N 个对话在磁盘上已无文件可删（未做任何删除，也未从列表隐藏）`。**只有宿主确认真的删掉了文件，才计入「已彻底删除」，才写 tombstone**；目标本来就不存在时如实说「无文件可删」，会话不会被隐藏。删除成功后再在 `localStorage` 记 tombstone（`session-trash:removed`），避免宿主列表事件滞后导致已删会话重新出现。彻底删除成功后弹窗与结果里都会提醒「需要重启一次 DSH 才会完全生效」（宿主缓存了会话列表与计数）。

### 删除工作区（方案乙）与混合选区

- 选区含「整个工作区」：该工作区**磁盘目录全部文件** + 该工作区**全部对话**的会话日志与投影缓存。宿主删除路由只接受已归档的会话，所以插件会先把该工作区里尚未归档的会话移入回收站（`archiveSession`，会中断正在运行的会话），再删目录、再逐条删会话文件；报告里只有「目录已删 **且** 该组全部会话都删成功」才写「已删除 1 个工作区」。
- 选区只含某工作区里的部分对话：只删这些对话的会话日志与投影缓存，磁盘文件不动（工作区本身仍保留）。
- 两者同时存在时使用合并弹窗，分区展示：工作区组写明路径、对话数；零散对话组写明 `删除范围：会话日志 + 投影缓存`。

磁盘目录直接真删，不进操作系统回收站（用户选定）。宿主侧的删除保护见下节。

## 安全约束（硬编码）

**会话删除路由 `/__session-trash/delete`**

- 会话 id 必须匹配 `^(?:session-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`（宿主注册表与 `sessions\` 目录名带 `session-` 前缀，投影缓存文件名是裸 UUID，两种输入都接受，前缀只影响目录名）。
- 白名单路径先全部解析/校验，再执行删除；每次 `rm` 的结果逐条记录，回报 `{removed, missing, complete, paths, failures[]}`：`removed` 只在真的删掉文件时为 `true`，`missing` 表示目标本来就不存在，不再隐藏已删条目、也不把「没有目标」当成功。
- 名字匹配分两段：先在**所有** `<home>\sessions\<project>\` 目录里收集「精确同名」与「仅尾点/尾空格不同」两桶；精确桶非空就只取精确桶，精确桶为空时只有尾点/尾空格桶**跨全部 project 合计恰好一条**才采用，多于一条则整体拒绝并逐条标 `ambiguous-name`。某个 project 目录 `readdir` 失败（非 ENOENT）或本身是链接时记一条 problem 并让整次删除失败——静默跳过等于谎报「已删干净」。
- 「无法排除精确名」时一律不采用替身（`fallbackBlocked`），三支证据来源分开记：① project 目录读不了 —— Lead 侧用 `icacls /deny` 实测到 `unreadable-project: EPERM … scandir`，路由 500、目标 0 条、look-alike 与精确目录都保留；② `sessions\` 下存在与会话同名的普通文件 —— 记 `unexpected-kind`；③ `sessions\` 下存在链接（junction/符号链接）—— 记 `redirecting-link`（即使链接名与会话无关也保守拒绝，真实 `sessions\` 只有 project 目录，不会误伤）。②③ 有 host 单测覆盖，① 只有探针 `.probe\r7-eacces.mjs`。
- **部分执行 + 明确失败**：若校验阶段已判定失败（`problems` 非空），已经删掉的合法目标不会回滚，结果里 `removed`/`paths` 如实列出、`complete:false`、路由回 500，日志同时记录删了哪些与被拒的路径。这是「能删的删了、不能删的说清楚」，不是成功。
- 仅 POST；token 常量时间比较；body ≤ 8KB；非归档会话 409；宿主归档集合不可读时 503 且不删任何文件。

**工作区目录删除路由 `/__session-trash/workspace-delete`**

- 目录路径只来自**当前存活的 `workspaceRegistry`**（`get(id)`/`list()`）；注册表不认识该 id 时 409，不删任何东西。
- 目录必须是注册表登记路径本身（`samePath` 校验），必须位于某个白名单根目录之下（**任意深度**），必须是真实目录（lstat 可见的符号链接 / junction 一律拒绝）。
- 拒绝：盘符根/文件系统根、操作系统 home、DSH home、DSH profile 目录、操作系统临时目录；以及内部包含这些受保护路径的目录。
- 先 `rm(recursive)` 再 `stat` 复核目录确已消失；未消失则回报 `delete-incomplete`。
- 白名单根：环境变量 `SESSION_TRASH_WORKSPACE_ROOTS`（`;` 分隔）> `SESSION_TRASH_WORKSPACE_ROOT` > 派生集合（DSH home 所在盘根 **＋** 每个存活注册工作区所在盘根，每请求重算）。
- 顺序保证：**磁盘目录删除成功之后**客户端才注销工作区注册；磁盘删除失败时注册保持不动，因此不存在「注册已删、盘未删」的中间态。

**通用**

- 客户端不使用 `innerHTML` 拼接用户数据（全部 React 文本节点）；UI 颜色只用 `--dsw-alias-*` 主题 token。
- 宿主两路由共用同一每进程随机 token，通过 `webserver/index-inject` 注入 `__DSH_SESSION_TRASH__ = {token, path, workspacePath, allowedRoots}`。
- 浏览器 HTTP 一律经 `window.fetch`（不使用裸 `fetch`/`localStorage` 全局引用），沙箱与测试可替换。

## 安装 / 生效 / 回滚

- 安装：`plugin_manager action=install_bundle target=D:\Plugin\plugins\session-trash`；profile 依赖 `"@local/session-trash": "link:D:/Plugin/plugins/session-trash"`。
- 生效：改 Host 半需重启 dsh web；改 Client 半刷新页面（F5）即可，HMR 轮询 `lib/client.js` 的 mtime/ctime/size。
- 回滚：`plugin_manager action=remove_bundle target=@local/session-trash`，随后重启 dsh web。
- **风险**：卸载只移除插件，不恢复已彻底删除的会话日志与已删除的工作区目录（不可逆操作无撤销）。

## 自检命令

```powershell
cd D:\Plugin\plugins\session-trash
node --check lib\client.js
node --check lib\index.js
node scripts\dump-locale.js --check          # 调用点用到的键是否都有定义 + locale 是否同步
node D:\Plugin\tests\host.test.js            # 宿主路由/白名单/受保护路径（13 例）
node D:\Plugin\tests\client.test.js          # 客户端加载、槽注册、弹窗与删除流程（16 例）
```

界面文案全部在 `lib\client.js` 的内置字典里（`zh`/`en` 两份，`t()` 绑定后者）；`locale/zh.json`、`locale/en.json` 只放插件在「插件」页显示的 `meta.title`/`meta.description`，且由 `scripts\dump-locale.js` 从同一份字典生成——**改界面文案要改 `client.js`，改完跑一次 `dump-locale.js`**（不带 `--check` 时写回两个 JSON）。

## 已知局限

- 归档时间只在「本插件发起归档」时记录（localStorage），其它途径归档的会话显示「—」；换浏览器/清缓存后时间丢失（不影响功能）。
- 回收站分组依赖会话快照里的 `cwd`；会话行没有 `cwd` 时归入「未分组」。
- 工作区删除改为「先删磁盘、成功再注销注册」：磁盘删除失败时注册保持不动，不会再出现「注册已删、磁盘仍在」的中间态。若磁盘已删而注销注册失败（重试一次仍失败），注册会残留成一个指向已消失目录的条目，需要用侧栏「移除工作区」清掉——这种情况 UI 不会报成功，会显示原因。
- 允许删除的根默认覆盖「DSH home 所在盘 + 每个存活注册工作区所在盘」的盘根（每请求重算），所以别的盘上的工作区开箱可删；需要收窄时用 `SESSION_TRASH_WORKSPACE_ROOTS`（`;` 分隔）显式声明，声明后只有所列的根被采纳。
- 彻底删除只能删两处白名单；历史上其它缓存副本不在本插件职责内。
- 30 天记忆只存在本浏览器 localStorage；清除站点数据后需要重新输入。
- 宿主路由使用每进程随机 token + 同源 POST，不额外引入 CSRF 框架（与 `dsh-client-connection` 的做法一致）。
- 若宿主 `workspaceRegistry` 服务不可读，会话删除返回「宿主部分不可用」，UI 不改变本地状态；宿主日志里会出现一行 `session-trash: workspace registry not resolvable without inject` 警告（不会因此丢掉路由——启动期读取服务属性曾让整个宿主半失效，现已改为 handler 内按请求读取）。
- 「彻底删除选中」只删选中对话的会话日志与投影缓存，**不会**删工作区磁盘目录；要删目录请用工作区行的「删除工作区」弹窗。
- 工作区删除前会把该工作区里未归档的会话移入回收站（宿主删除路由只接受已归档会话）；若其中某个会话正被运行，`archiveSession` 会先中断它。

## 验收对照（A1–A11）

逐项的「期望行为 / 涉及函数与路由 / 失败时最可能的原因」见 `D:\Plugin\docs\A1-A11-对照表.md`；需要收窄或覆盖默认盘根时设 `SESSION_TRASH_WORKSPACE_ROOTS`（`;` 分隔，声明后只有所列根被采纳）。

## 宿主契约（实现依据）

- `ctx.webServer.register({kind:"exact", path, handler(req,res)})` 返回 disposer；路由 owner 自担请求策略（`dsh-host-webserver`）。
- 页面注入：`ctx.on("webserver/index-inject", table => table.push({kind:"global", name, value}))`，浏览器侧读 `globalThis.__DSH_SESSION_TRASH__`。
- 归档集合：`ctx.get("workspaceRegistry").archivedSessionIds`（**只能在 handler / index 注入回调里按请求读取**；`apply()` 启动期直接读 `ctx.workspaceRegistry` 会抛 `cannot get property "workspaceRegistry" without inject`，整个宿主半因此不挂载——这是本次真机 405 的根因）；工作区路径：`workspaceRegistry.get(id).path`；注销：`ctx.workspaces.delete(id)`（**只删注册，保留目录与全部会话日志**，故磁盘删除与会话删除都由本插件完成）。
- 归档/恢复走客户端 `ctx.uiWorkspace.archiveSession/unarchiveSession`（回退 `ctx.workspaces.*`）。
