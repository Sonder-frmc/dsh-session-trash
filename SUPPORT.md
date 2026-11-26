# Support

## 先看这里

大多数问题在这两节里就能解决：

- **装不上 / 不生效** → 看 [README](README.md) 的「安装」与「已知局限」。
  - 改了 Host 半（`lib/index.js`）**必须重启 `dsh web`**；改了 Client 半（`lib/client.js`）刷新页面即可。
  - 插件「删除了但要重启一次才完全生效」是宿主缓存会话列表导致的，属已知行为，不是 bug。
- **删不掉 / 报错** → 看 [README](README.md) 的「安全约束」，按路由返回的错误分类对号：

| 返回的 `error` / 提示 | 含义 | 怎么办 |
|---|---|---|
| `not-archived` | 宿主只允许删「已在回收站」的会话 | 先把会话移入回收站，再从回收站彻底删除；用「删除工作区」时插件会自动归档 |
| `workspace-unknown` | 工作区注册表不认识这个 id | 工作区可能已被移除注册，刷新页面再看 |
| `outside-root` | 工作区目录不在允许删除的根之下 | 用 `SESSION_TRASH_WORKSPACE_ROOTS` 显式声明允许的根 |
| `redirecting-link` | 路径是符号链接 / junction | 插件拒绝跟随链接；换用真实路径 |
| `unexpected-kind` | 白名单路径存在但不是预期类型（缓存槽是目录等） | 手动检查该路径，通常是历史遗留文件 |
| `ambiguous-name` | 会话名匹配到多个候选（尾点/尾空格不同的目录） | 手动确认哪个是你真正的会话目录后处理 |
| `body-too-large` / `invalid-session-id` / `unauthorized` | 请求本身有问题 | 正常 UI 不会触发；若出现请开 issue 并附宿主日志 |
| 「宿主部分不可用，文件未删除」 | 宿主半没挂载（token 未注入） | 重启 `dsh web`；宿主日志里搜 `session-trash:` |

## 问问题 / 报 bug

- 用 [Issues](https://github.com/Sonder-frmc/dsh-session-trash/issues) 提，bug 请用自带的表单；
- 安全漏洞**不要**开公开 issue，见 [SECURITY.md](SECURITY.md)。

## 提问时请附上

1. DSH 版本、本插件版本（`package.json` 里的 `version`）；
2. 你点了哪个入口（会话右键 / 回收站面板 / 工作区右键）；
3. 界面上的完整提示文字，或路由返回的 `error`；
4. 宿主日志里以 `session-trash` 开头的行；
5. 已脱敏的路径（用 `D:\Work\<project>\` 的写法，不要贴真实会话 id 或 token）。

## 不支持的范围

- 把插件改到非 DSH 的宿主上运行；
- 恢复已被「彻底删除」的会话日志、或已被「删除工作区」删掉的目录——**不可逆操作没有撤销**；
- 依赖旧版 DSH 契约的兼容性问题（请先升级）。
