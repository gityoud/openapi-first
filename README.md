# openapi-first

一个跨 agent 的 Skill：在 proposal、spec、Issue 或计划确定 HTTP API 形状的同时，生成并审核 OpenAPI 3.1 契约，而不是实现后补文档。

## 安装

```bash
npx skills@latest add gityoud/openapi-first
```

安装后只有一个用户能力：`/openapi-first`。它可由 agent 自动触发，也可手动调用；内部 runtime 不是面向用户的 CLI。

## 工作方式

- 项目只维护并提交根目录唯一的 `openapi.yaml`；不创建 fragments、operations 目录、意图文件或 mock server。
- agent 先展示路径、认证、输入、输出、错误、生命周期状态、OpenAPI Links 和契约 diff，等待明确批准才写入。
- 新增或变更 operation 是 `planned`；实现和验收完成并确认契约一致后才是 `implemented`。
- 业务参数、请求/成功响应字段和变更的 component schema 字段必须有具体的领域说明；runtime 会拒绝缺失说明、无效状态和未知 Link operationId。
- 初始化会预览 `openapi.yaml`；仅在已有 `AGENTS.md` 时添加一段与工具无关的 HTTP API Contract Gate。

不涉及外部 HTTP API 的规划应明确记录：**无 HTTP API 变更**。

## 维护者发布

发布使用 GitHub 仓库 `gityoud/openapi-first` 与 npm package `@youdang/openapi-first-runtime`。不要在 README 把 runtime 当作另一项用户产品。

```bash
npm install
npm test
npm publish --access public
```

MIT licensed.
