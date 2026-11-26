## 这个 PR 做了什么

<!-- 一句话说清行为变化 -->

## 为什么

<!-- 关联 issue；如果是缺陷，说清原来的错误行为是什么 -->

## 怎么证明

<!-- 贴自检输出。涉及删除逻辑的，必须附一条「改坏代码它会红」的回归测试 -->

```powershell
node --check plugins\session-trash\lib\index.js
node --check plugins\session-trash\lib\client.js
node plugins\session-trash\scripts\dump-locale.js --check
node tests\host.test.js
node tests\client.test.js
```

## 检查表

- [ ] 五条自检全绿（host 21/21、client 23/23）
- [ ] 改了界面文案 → 已重跑 `dump-locale.js`（不带 `--check`）并提交了 `locale/*.json`
- [ ] 改了删除逻辑 → 附了能证伪的回归测试（不是只测文案）
- [ ] 没有新增运行时依赖；Client 半没有 `require` 任何 `@deepseek-ai/dsh-*` 包
- [ ] 行为有变化 → 同步更新了 `README.md`（安全约束 / 已知局限）与 `CHANGELOG.md`
- [ ] 没有顺手重排无关文件的缩进或换行
