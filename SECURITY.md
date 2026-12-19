# 安全策略（SECURITY）

## 支持范围

本项目当前提供的是**接口契约（openapi.yaml）、本地 Mock Server、fixtures 与调用示例**，不包含真实用户数据或生产密钥。

| 组件 | 是否接收安全报告 |
|---|---|
| `mock-server.js`（本地 127.0.0.1 开发工具） | 是（如路径穿越、崩溃、注入） |
| `examples/ipr-client.mjs`、`tools/` | 是 |
| `openapi.yaml` / `prompts.yaml` 中的安全设计缺陷 | 是 |
| 线上站点 `ipr.red` 与其后端（本仓库未包含） | 请同时通过站点页脚公布的联系渠道告知 |

## 报告方式

请通过 GitHub 仓库的 **Security → Report a vulnerability** 私密报告，**不要**在公开 Issue 中贴出利用细节或真实凭据。
报告时请尽量包含：受影响文件与版本、复现步骤、最小化 PoC、影响评估。我们会在确认后尽快回复，并在修复完成前与你协调披露时间。

## 已知设计边界（非漏洞）

- Mock Server 只监听 `127.0.0.1`，**不校验**请求体、token 与业务状态，仅用于本地契约联调，禁止暴露到公网；
- `fixtures/` 中所有 hash、txid、区块高度均为**虚构示例**，不对应真实链上交易；
- `prompts.yaml` 的 `injection_patterns` 只是确定性快速拒绝层，不能替代后端权限控制与输出校验。
