# Security Policy

## 这个插件能做什么（为什么安全报告很重要）

`session-trash` 持有的是**永久删除**能力，不是只读展示：

- 删除 `<dshHome>/sessions/<项目目录>/<会话 id>/` 与 `<dshHome>/storages/session_projcache/sessions/<会话 id>.json`；
- 删除工作区注册表登记在册的目录（连同其中所有文件）；
- 上述删除**不进操作系统回收站，没有撤销**。

因此任何让它**删错对象**或**谎报已删**的问题都按安全问题对待，而不是普通 bug。

## 支持版本

只维护 `main` 分支最新版本。旧版本请先升级再确认问题是否仍存在。

## 怎么报告

**请不要开公开 issue。** 用 GitHub 的私密漏洞报告：

> 仓库首页 → **Security** 标签页 → **Report a vulnerability**
> 或直接访问 `https://github.com/Sonder-frmc/dsh-session-trash/security/advisories/new`

如果私密报告不可用，可以私信 [@Sonder-frmc](https://github.com/Sonder-frmc)。

## 报告时请附带什么

- DSH 版本、本插件版本；
- 复现步骤（能指到具体入口最好：会话右键 / 回收站面板 / 工作区右键）；
- 路由返回的 `error` 字符串（例如 `outside-root`、`redirecting-link`、`unexpected-kind`、`ambiguous-name`、`not-archived`）；
- 宿主日志里以 `session-trash` 开头的行。

## 不要贴出来的东西

- 真实会话 id、真实工作区路径、任何形式的宿主 token；
- 你自己或别人的 `workspace.json` 全文；
- 截图里带完整路径的部分请打码。

需要路径举例时，用 `D:\Work\<project>\` 这种脱敏写法。

## 会被当作安全问题的情形

| 类别 | 举例 |
|---|---|
| 路径逃逸 | 删除落到白名单之外（`sessions/` 与 `session_projcache/` 两处之外），或 `withinRoot` 可被绕过 |
| 链接跟随 | 符号链接 / junction 被跟随，导致删掉链接目标而不是链接本身 |
| 白名单外删除 | 删除工作区以外的目录，或删掉「只删选中会话」之外的会话 |
| 假成功 | 磁盘没变却被报告为「已彻底删除」/「已删除 1 个工作区」 |
| 越权调用 | 无 token、错 token、跨站请求能触发删除；或 token 可从页面外读取 |
| 受保护路径 | 能删到盘符根、用户 home、DSH home、profile 目录、系统临时目录 |
| 信息泄露 | 插件把会话 id、路径、token 写进日志或注入到非预期位置 |

## 不会被当作安全问题的情形

- 需要先拿到用户本人对该机器的文件系统写权限才能触发的「误操作」；
- 用户在确认弹窗里输入了确认语之后主动选择删除——这是设计行为；
- 宿主自身缓存导致「删除后需要重启一次才完全生效」——这是已知局限，README 有写；
- 依赖旧版 DSH 的契约漂移问题（请先升级）。

## 处理方式

收到报告后我会先复现；确认后修复并在 CHANGELOG 里注明，必要时发布安全公告。由于这是个人维护的项目，不承诺固定时限，但会尽快回复。
