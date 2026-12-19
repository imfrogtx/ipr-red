# 参与贡献（CONTRIBUTING）

感谢愿意一起把「发布即存证」做扎实。本仓库偏好**小步、可复现、可验证**的改动。

## 先聊再写（规范与接口变更）

- 涉及 `openapi.yaml` 的路径、字段、状态机、错误码变更：**先开 Issue**，说明动机、兼容性影响与迁移方式，达成共识后再提 PR（lazy consensus：7 天内无明确异议即可推进）。
- 涉及 `docs/cep-charter-and-standard-v0.1.html`（协议标准框架）变更：请引用具体章节号，并说明是否影响已有实现。
- 纯文档勘误、fixture 修正、样例补充：直接提 PR 即可。

## 本地开发流程

```bash
# 1. fork & clone 后
node mock-server.js            # 终端 A：起 mock（http://127.0.0.1:8787/v1）
node examples/quickstart.mjs   # 终端 B：13 个接口端到端

# 2. 改动后自检
node --check mock-server.js && node --check examples/ipr-client.mjs && node --check examples/quickstart.mjs
node examples/quickstart.mjs
newman run postman/ipr-red-publish-to-prove.postman_collection.json \
  -e postman/ipr-red-local-mock.postman_environment.json
python3 -c "import yaml; from openapi_spec_validator import validate_spec; validate_spec(yaml.safe_load(open('openapi.yaml', encoding='utf-8'))); print('openapi OK')"
```

**改动清单对照**（改了 A 别忘了 B）：

| 改了什么 | 必须同步 |
|---|---|
| 接口字段 / 状态 / 错误码 | `openapi.yaml`、`fixtures/`、`docs/api-examples.md`、`docs/api-examples.html` |
| fixtures 数据 | 运行 `node tools/build-postman.mjs` 重新生成集合 |
| mock 路由 / 场景 | `fixtures/routes.json`、README 场景表、`docs/api-examples.md` 附录 |
| 文档结论 / 口径 | `docs/prd-publish-to-prove.html` 与 `docs/cep-charter-and-standard-v0.1.html` 保持一致 |

## 提交规范

- 一个 PR 只做一件事；标题写清楚改了什么（中文/英文均可）。
- **DCO 签署**：每次提交都加 `Signed-off-by`，等价于确认你有权按本仓库许可提交该贡献：

```bash
git commit -s -m "fix: correct hash example in api-examples"
```

- 提交信息建议用 `feat:` / `fix:` / `docs:` / `test:` 前缀。
- 本仓库早期**不要求 CLA**；如果未来引入，会单独公告并只对新贡献生效。

## 数据与隐私红线

- **禁止**提交真实用户数据、真实姓名/手机号/邮箱、token、密钥、签名私钥、生产环境配置。
- `fixtures/` 一律使用虚构示例（现有统一示例：`w_7f3a91c2` / `work-8f3a91` / `林远` 等）。
- 存证接口示例中的 `hash` / `txid` 必须标明为演示值，不得暗示真实链上交易。

## 许可

- 代码（`mock-server.js`、`examples/`、`tools/` 及接口契约）按 **Apache-2.0** 提交与分发。
- 文档与样例数据（`docs/`、`README.md`、`fixtures/` 等）按 **CC BY-SA 4.0** 提交与分发。
- 「IPR.RED」名称与标识不随许可授权。

## 安全披露

请通过 GitHub 仓库的 **Security → Report a vulnerability** 私密报告，不要在公开 Issue 中贴出利用细节。我们会尽快确认并回复。
