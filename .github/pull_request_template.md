## 改了什么

<!-- 一句话说明改动与关联 Issue -->

## 改动类型

- [ ] 契约 / 接口（`openapi.yaml`）
- [ ] Mock / fixtures / Postman
- [ ] 文档 / 示例
- [ ] 测试 / CI / 工具

## 自检

- [ ] `npm run check`
- [ ] `npm test`
- [ ] `npm run check:links`
- [ ] `python3 tools/validate_openapi.py`
- [ ] 改了 fixtures 已运行 `node tools/build-postman.mjs`

## 同步确认

- [ ] 接口字段/状态/错误码改动已同步 `openapi.yaml`、`fixtures/`、`docs/api-examples.md`
- [ ] 未提交真实用户数据、token、密钥或真实链上私钥
- [ ] 提交已带 `Signed-off-by`（`git commit -s`）
