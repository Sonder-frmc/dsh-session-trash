# Contributing

感谢你有兴趣改进 `session-trash`。这是一个 DSH Web 插件，由 **Host 半**（`plugins/session-trash/lib/index.js`）和 **Client 半**（`plugins/session-trash/lib/client.js`）组成——两端各跑在不同的运行时里，**改哪一半决定了怎么验证**。

## 动手之前

1. 装好 Node.js（开发时用的是 v24，最低 v20）与 DSH 桌面端。
2. 把仓库 clone 到一个工作目录，**不要**直接在 DSH profile 的 `node_modules` 里改。
3. 在仓库根目录跑一次 `npm install`（只装 `react` / `react-test-renderer` 两个开发依赖，供 Client 半的测试渲染组件用；插件运行时不需要它们）。
4. 跑一遍下面的自检，确认基线是全绿的。

## 自检（提交前必须全绿）

```powershell
npm install                    # 只需一次

node --check plugins\session-trash\lib\index.js
node --check plugins\session-trash\lib\client.js
node plugins\session-trash\scripts\dump-locale.js --check
node tests\host.test.js        # 期望 21 pass / 0 fail
node tests\client.test.js      # 期望 23 pass / 0 fail
```

一条命令跑完整套门禁（就是 CI 会跑的那组）：

```powershell
npm run check
```

任何一条红都不要提交。测试用的是 Node 内置 `assert`，除上面两个开发依赖外不需要别的包。
Host 半的测试不依赖 `npm install`，单独跑 `node tests\host.test.js` 也能过；Client 半的测试没有 `node_modules` 会报 `Cannot find module 'react'`。

## 改界面文案的规矩

界面文案**只有一个真相**：`lib/client.js` 里的内置字典（`zh` 与 `en` 两份）。

- 改文案 → 改 `client.js` → 跑一次 `node plugins\session-trash\scripts\dump-locale.js`（**不带 `--check`**）把 `locale/zh.json` 与 `locale/en.json` 重新生成。
- 不要手改 `locale/*.json`：那两个文件只承载插件页显示的 `meta.title` / `meta.description`，是脚本产物。
- `--check` 会同时检查「代码里用到的键是否都有定义」和「两个 JSON 是否与字典同步」。

## 改删除逻辑的规矩（重要）

这个插件的全部 P0 缺陷都是同一个形状：**声称删了，其实没删**。所以：

> 任何触碰 `existingTargets` / `deleteSessionData` / `deleteWorkspaceDirectory` / `deletePlanned` 的 PR，**必须同时附一条能证伪的回归测试**——也就是「改坏代码它会红」的那种测试。

反例（不要这样写）：测试里让宿主返回一个手写的 `{removed: true}` 然后断言「界面说已删除」。这只测了文案，没测行为。

正例的形状：构造真实的临时 `DSH_HOME`（`sessions/projects/<id>/log.jsonl` + `storages/session_projcache/sessions/<uuid>.json`），驱动真实的路由 handler，然后断言**磁盘上真的没有那个文件了**，并且断言失败路径下**磁盘没有被改动**。

已有的 `tests/host.test.js`、`tests/client.test.js` 里能直接抄形状。

## 命名与风格

- 标识符用英文，注释与界面文案用中文（或中英双语，跟现有代码一致）。
- 不引入新的运行时依赖：Host 半只依赖 Node 内置模块，Client 半只依赖宿主提供的 `react`。
- Client 半**不要** `require` 任何 `@deepseek-ai/dsh-*` 包——它们的 API 会变，而纯 JS 插件没有类型检查兜底。
- UI 颜色只用 `--dsw-alias-*` 主题 token，不要写字面色值。

## 提 Issue

- bug 请用 `.github/ISSUE_TEMPLATE/bug_report.yml` 的表单；
- **安全漏洞不要开公开 issue**，见 [SECURITY.md](SECURITY.md)；
- 贴路径时请脱敏（`D:\Work\<project>\` 这种写法），不要贴真实会话 id、真实工作区路径或任何 token。

## 提 Pull Request

- 一个 PR 只做一件事；标题用「区域: 做了什么」的形状（例：`host: 拒绝落在白名单外的会话目录`）。
- 描述里写清：**改了什么行为**、**为什么**、**怎么证明**（贴自检输出）。
- 涉及行为变更的，同步更新 `README.md` 的「安全约束」或「已知局限」，以及 `CHANGELOG.md`。
- 不要顺手重排无关文件的缩进/换行——那会让 review 变难。

## License

提交即表示你同意你的贡献按本仓库的 [MIT License](LICENSE) 授权。
