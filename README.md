# session-trash — 会话回收站（DSH Web 插件）

> DSH Web 客户端的「删除对话 → 进回收站」可逆流程插件：把会话移入回收站、随时恢复；确需清理时，可永久删除会话日志与投影缓存，或把整个工作区连同磁盘目录一起删除。
>
> **这个包名是本地作用域包名（`@local/session-trash`），不发布到 npm registry。** 安装方式见下方「安装」。

---

## 它做什么

| 入口 | 行为 | 可逆 |
|---|---|---|
| 会话右键 →「移入回收站」 | 归档会话（运行中的会先中断） | ✅ 可恢复 |
| 左栏「回收站」图标 | 打开回收站面板：按工作区分组、单条/批量恢复、彻底删除 | — |
| 工作区右键 →「删除工作区」 | ⚠️ **不可逆**：先归档该工作区全部会话 → 删磁盘目录 → 逐条删会话日志与投影缓存 → 注销注册 | ❌ |
| 回收站面板 →「彻底删除选中」 | ⚠️ **不可逆**：删除所选会话的会话日志与投影缓存（不动工作区目录） | ❌ |

两个不可逆动作都要求先把确认语 `本人已阅读并理解上述告知` 逐字输入一次；确认后 **30 天内** 免重复输入（只存在本浏览器 `localStorage`，换浏览器/清缓存后需要重新输入）。

**删除范围只有两处白名单**：

- `<dshHome>/sessions/<单层项目目录>/<sessionId>/`
- `<dshHome>/storages/session_projcache/sessions/<sessionId>.json`

磁盘目录是**直接真删**，不进操作系统回收站。

---

## 界面

| 会话右键 →「移入回收站」 | 工作区右键 →「删除工作区」 |
|---|---|
| ![会话右键菜单里的「移入回收站」，左栏同时出现「回收站」入口](plugins/session-trash/screenshots/01-move-to-trash.png) | ![删除工作区确认框：红色警示、工作区名与磁盘路径、对话数、删除范围、确认语输入](plugins/session-trash/screenshots/02-delete-workspace.png) |

| 回收站面板 | 彻底删除对话 |
|---|---|
| ![回收站面板：按工作区分组、勾选单条、顶部批量条（取消全选 / 恢复选中 / 彻底删除选中）](plugins/session-trash/screenshots/03-trash-panel.png) | ![彻底删除确认框：红色警示、删除范围、待删对话列表、确认语输入与「重新输入确认」](plugins/session-trash/screenshots/04-delete-sessions.png) |

> 截图为 DSH 桌面版真实界面；工作区名、对话标题与磁盘路径取自使用现场。

---

## 安装

本插件是 DSH bundle（`package.json` 里 `dsh.bundle.patch` 指向 `cordis.patch.yml`），安装由宿主的插件管理器负责：

```
plugin_manager action=install_bundle target=<本仓库路径>\plugins\session-trash
```

- 改 **Host 半**（`lib/index.js`）：需要重启 `dsh web`。
- 改 **Client 半**（`lib/client.js`）：刷新页面（F5）即可。
- 卸载：`plugin_manager action=remove_bundle target=@local/session-trash`，随后重启。
- ⚠️ 卸载**不会**恢复已被彻底删除的会话日志与已删除的工作区目录——不可逆操作没有撤销。

---

## 安全约束（硬编码，不是配置）

### 会话删除路由 `/__session-trash/delete`

- 会话 id 必须匹配 `^(?:session-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`（注册表与目录名带 `session-` 前缀，投影缓存文件名是裸 UUID，两种输入都接受）。
- 先把全部白名单路径解析/校验完再动手；逐条记录 `rm` 结果，回报 `{removed, missing, complete, paths, failures[]}`。**只有真的删掉文件才 `removed: true`**；目标本来不存在报 `missing`，**不会被当成成功**，也不会把会话从列表隐藏。
- 名字匹配分两段：先在**所有** `<home>\sessions\<project>\` 里收集「精确同名」与「仅尾点/尾空格不同」两桶；精确桶非空只取精确桶；精确桶为空时，只有尾点/尾空格桶在**跨全部 project 合计恰好一条**时才采用，多于一条整体拒绝并逐条标 `ambiguous-name`。
- 某个 project 目录 `readdir` 失败（非 ENOENT）、本身是链接、或 `sessions\` 下存在与会话同名的普通文件/链接时，**一律不采用替身**（`fallbackBlocked`），记 `unreadable-project` / `redirecting-link` / `unexpected-kind` 并让整次删除失败——静默跳过等于谎报「已删干净」。
- 部分执行 + 明确失败：已删掉的合法目标不回滚，结果里 `removed`/`paths` 如实列出、`complete: false`、路由回 500。这是「能删的删了、不能删的说清楚」，**不是成功**。
- 仅 POST；token 常量时间比较；body ≤ 8 KB；非归档会话 409；宿主归档集合不可读时 503 且不删任何文件。

### 工作区目录删除路由 `/__session-trash/workspace-delete`

- 目录路径**只来自当前存活的 `workspaceRegistry`**；注册表不认识该 id → 409，不删任何东西。
- 路径必须等于注册表登记路径、必须位于某个白名单根之下（任意深度）、必须是真实目录（符号链接 / junction 一律拒绝）。
- 拒绝：盘符根/文件系统根、操作系统 home、DSH home、DSH profile 目录、操作系统临时目录，以及内部包含这些受保护路径的目录。
- 先 `rm(recursive)` 再 `stat` 复核确已消失；未消失回报 `delete-incomplete`。
- 白名单根优先级：环境变量 `SESSION_TRASH_WORKSPACE_ROOTS`（`;` 分隔）> `SESSION_TRASH_WORKSPACE_ROOT` > 派生集合（DSH home 所在盘根 **＋** 每个存活注册工作区所在盘根，每请求重算）。需要收窄时用前者显式声明。
- 顺序保证：**磁盘目录删成功之后**客户端才注销注册；磁盘删除失败时注册不动，不存在「注册已删、盘未删」的中间态。

### 通用

- 客户端不使用 `innerHTML` 拼接用户数据（全部 React 文本节点）；UI 颜色只用 `--dsw-alias-*` 主题 token。
- 两条路由共用同一个每进程随机 token，经 `webserver/index-inject` 注入 `__DSH_SESSION_TRASH__ = {token, path, workspacePath, allowedRoots}`。
- 浏览器 HTTP 一律经 `window.fetch`，便于沙箱与测试替换。
- 宿主侧不发起任何出站网络请求，不写白名单之外的文件。

---

## 自检

Host 半只依赖 Node 内置模块，**不需要** `npm install` 就能单独跑；Client 半的测试要渲染真实 React 组件，需要先装开发依赖：

```powershell
cd <本仓库>
npm install                 # 只装 react / react-test-renderer（开发依赖，不进插件产物）

node --check plugins\session-trash\lib\index.js
node --check plugins\session-trash\lib\client.js
node plugins\session-trash\scripts\dump-locale.js --check   # 调用点键全定义 + locale 同步
node tests\host.test.js                                     # 21 例：路由/白名单/受保护路径/名字仲裁
node tests\client.test.js                                   # 23 例：槽注册/弹窗/删除流程/失败文案
```

或者一条命令跑完整套门禁（语法 + locale + 两套测试）：

```powershell
npm run check
```

> 插件运行时**不需要**这些依赖：`react` 由宿主提供，`devDependencies` 只在跑测试时用。
> 若你只想跑 Host 半的测试，`node tests\host.test.js` 在未 `npm install` 时也能跑通。

界面文案全部在 `lib/client.js` 的内置字典（`zh`/`en`）；`locale/*.json` 只放插件页显示的 `meta.title`/`meta.description`，由 `scripts\dump-locale.js` 从同一份字典生成。**改界面文案要改 `client.js`，改完跑一次 `dump-locale.js`。**

---

## 已知局限

- 工作区删除采用「先删磁盘、成功再注销」；若磁盘已删而注销注册失败（重试一次仍失败），会残留一个指向已消失目录的注册条目，需要用侧栏「移除工作区」清掉——UI 会显示原因，不会报成功。
- 回收站分组依赖会话快照的 `cwd`；没有 `cwd` 的会话归入「未分组」。工作区删除的范围以注册表的 `sessionIds` 为准。
- 归档时间只在本插件发起归档时记录（`localStorage`），其它途径归档显示「—」。
- 30 天记忆只存在本浏览器；清除站点数据后需要重新输入确认语。
- 彻底删除只覆盖两处白名单；历史上其它缓存副本不在本插件职责内。
- 若宿主 `workspaceRegistry` 不可读，会话删除返回「宿主部分不可用」，UI 不改变本地状态，宿主日志出现一行 `session-trash: workspace registry not resolvable without inject`。
- 会话名匹配对「单个仅尾点/尾空格不同的候选」采用为设计选择：否则无法删除历史上带尾点/尾空格的会话目录；出现两个及以上候选时整体拒绝。

---

## 宿主契约（实现依据）

- `ctx.webServer.register({kind:"exact", path, handler(req,res)})` 返回 disposer；路由 owner 自担请求策略。
- 页面注入：`ctx.on("webserver/index-inject", table => table.push({kind:"global", name, value}))`，浏览器侧读 `globalThis.__DSH_SESSION_TRASH__`。
- 归档集合 `ctx.get("workspaceRegistry").archivedSessionIds` 与工作区路径 `workspaceRegistry.get(id).path` **只能在 handler / index 注入回调里按请求读取**；`apply()` 启动期直接读 `ctx.workspaceRegistry` 会抛 `cannot get property "workspaceRegistry" without inject`，导致整个宿主半不挂载。
- 注销：`ctx.workspaces.delete(id)` **只删注册、保留目录与全部会话日志**，所以磁盘删除与会话删除都由本插件自己完成。
- 归档/恢复走客户端 `ctx.uiWorkspace.archiveSession/unarchiveSession`（回退 `ctx.workspaces.*`）。

---

## License

MIT，见仓库根 [LICENSE](../LICENSE)。
