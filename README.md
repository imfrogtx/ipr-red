# IPR.RED · 发布即存证

> **Publish to Prove** —— 把「谁先创作」交给数学与比特币，而不只是等一张证书。
>
> 共识存证协议（CEP, Consensus Evidence Protocol）的开放参考实现、接口契约与公开文档。

**在线站点**：[https://ipr.red](https://ipr.red) ｜ **开源仓库**：[github.com/imfrogtx/ipr-red](https://github.com/imfrogtx/ipr-red)

**一句话**：作品提交 → 客户端/服务端双算 SHA-256 → 审核 → 批量 Merkle 根写入 Bitcoin（`OP_RETURN`）→ 生成可离线保存的证书 → 任何人可独立验证。**平台不在了，存证还在。**

本仓库是 IPR.RED「发布即存证」的开源底座：一份可执行的 OpenAPI 3.0.3 契约、一个零依赖本地 mock、一套 29 份样例数据的 fixtures、Postman 集合与三语调用示例。上链网关、自动建页、支付等商业实现不在此仓库，但契约、样例与验算方式全部公开——**先有公共协议，后有商业实现**。

> **当前状态（2026-12-20 更新）**：P0-1a 真实最小闭环后端已上线——`https://api.ipr.red`（邮箱验证码 + 邀请码内测注册、作品提交与人工审核、额度账本、每日 00:30 批次与 Merkle 根、阶段 A 离线签名 PSBT、证书 JSON/HTML、`/v1/verify` 四选一验证）与 `*.ipr.red` 泛解析公开页已部署。**仍处于内部试运行**：钱包地址尚未配置，真实比特币批次尚未跑过；作者签名（v0.2）与授时源按 v0.2 方案在 M3 后排期；`https://ipr.red/publish` 演示页仍为前端原型（上链数据为模拟）。 `https://ipr.red/5min` 为 5 分钟版摘要（只写已核内部机制，外部事实待核）；`/terms`、`/privacy` 为原型阶段用户协议与隐私政策。 协议规则、Merkle 测试向量与证书字段见 [`docs/protocol-publish-to-prove-v0.1.html`](docs/protocol-publish-to-prove-v0.1.html)，零依赖验算工具 `node tools/verify-proof.mjs --test`。

---

## 它做什么 / 不做什么

| | 做什么 | 不做什么（诚实边界） |
|---|---|---|
| 证明 | 某份内容在某一时刻**已存在且未被改动** | ❌ 不证明「你是著作权人」——**存证 ≠ 确权** |
| 存储 | 摘要上 Bitcoin；正文按 `public` / `private` 两档处理 | ❌ 不替代版权登记、商标注册、专利申请 |
| 撤回 | 作者可下架公开页（`410`） | ❌ 链上指纹不可删除——「撤回的是展示，撤不回的是存在过」 |
| 平台 | 离线证书自包含，断网/换电脑可双击打开 | ❌ 不依赖本仓库任何服务存活才能验证 |

> 完整立法/合规边界见 [`docs/prd-publish-to-prove.html`](docs/prd-publish-to-prove.html) 第 07 章与 [`docs/cep-charter-and-standard-v0.1.html`](docs/cep-charter-and-standard-v0.1.html) 第 11 章。

---

## 文档地图

| 文档 | 内容 |
|---|---|
| [`docs/api-examples.md`](docs/api-examples.md) | **13 个接口调用示例**（cURL / JavaScript / Python + 错误码 + 端到端链路） |
| [`docs/api-examples.html`](docs/api-examples.html) | 同上 HTML 版（三语切换、一键复制） |
| [`docs/prd-publish-to-prove.html`](docs/prd-publish-to-prove.html) | **产品需求文档（PRD）**：状态机、上链流程、审核与合规、离线证书、定价逻辑、数据模型、接口清单、验收标准 |
| [`docs/prd-pricing.html`](docs/prd-pricing.html) | **收费方案 PRD**：四档套餐（¥0 / ¥9.9 / ¥99 / ¥999）、额度扣减、订单支付状态机、订阅生命周期、合规文案红线、埋点指标与验收标准 |
| [`docs/demo-publish-to-prove.html`](docs/demo-publish-to-prove.html) | **功能原型（Demo）**：浏览器内真实计算 SHA-256、生成证书卡、下载离线证书（上链为演示） |
| [`docs/cep-charter-and-standard-v0.1.html`](docs/cep-charter-and-standard-v0.1.html) | **共识存证协议 · 开源章程与标准框架（草案 v0.1）**：数据模型、关键过程、治理与确权语义 |
| [`docs/manifesto-ipr-revolution.html`](docs/manifesto-ipr-revolution.html) | 背景思想：《知识产权革命 · 完整体系》——为什么要把「权威授予」改成「共识 + 数学信用」 |
| [`docs/manifesto-domain-revolution.html`](docs/manifesto-domain-revolution.html) | 姊妹运动：《域名革命 · 完整体系》（`dnr.pub`）——多后缀平权 |
| [`docs/org-and-division.html`](docs/org-and-division.html) | **组织与分工规划**：ipr.red（运动层）/ 共识存证协议（公共开源层）/ 天下必治 `tianxia.biz`（商业引擎）三层架构与角色分工 |
| [`docs/protocol-publish-to-prove-v0.1.html`](docs/protocol-publish-to-prove-v0.1.html) | **发布即存证协议附录 v0.1（P0-1a 定稿）**：指纹归一化、Merkle 规则与测试向量、OP_RETURN 载荷、批次交易与阶段 A/B、证书字段 v1.1、口径红线 |
| [`docs/prd-p0-1-minimal-loop.html`](docs/prd-p0-1-minimal-loop.html) | **P0-1 真实最小闭环需求清单（v1.0 已拍板）**：范围与原则、需求条目、验收口径、2026-12-20 拍板记录与开工状态 |
| [`docs/prd-v0.2-tsa-signature.html`](docs/prd-v0.2-tsa-signature.html) | **v0.2 授时源与数字签名方案（v1.0 已拍板）**：TSA 策略（开发期公共测试 TSA / 境外免费）、失败放行口径、作者签名（Ed25519 优先 + JCS + 域分离）、L1 邮箱身份与排期 |
| [`docs/five-min-summary-framework.html`](docs/five-min-summary-framework.html) | **5 分钟版摘要与事实出处框架（v1.0 已拍板）**：独立页 `/5min`、已核内部机制 R-1/2/3/4/5/11/12、事实清单编号与状态口径 |
| [`docs/prd-ai-dual-engine.html`](docs/prd-ai-dual-engine.html) | **AI 双引擎 PRD**：创作体检（自查 / 风险提示）+ 点子陪练（追问补全 / 方向启发），含 RAG、输出 schema、护栏与熔断 |
| [`prompts.yaml`](prompts.yaml) | **AI 双引擎 System Prompt 配置**：两套 prompt、禁用词、注入规则、免责声明，可直接加载 |
| [`docs/logo-proposals.html`](docs/logo-proposals.html) | **IPR.RED 标志设计稿（16 款）**：字母标 / 印章标 / 对称 R / 翻转 R 等方案与选型记录（图片在 `docs/generated-images/`） |

> HTML 文档均可直接用浏览器打开、离线保存或打印为 PDF。

---

## 快速开始（3 步）

环境：**Node.js 18+**（`fetch` 内置，零 npm 依赖）。`newman` 与 `openapi-spec-validator` 仅自检时可选。

```bash
# 1) 起本地 mock（默认 http://127.0.0.1:8787/v1）
node mock-server.js

# 2) 新开一个终端，跑端到端脚本：13 个接口一条龙（约 1 秒）
node examples/quickstart.mjs

# 3) 独立验算协议测试向量（Merkle 根 / 证明 / OP_RETURN 载荷）
node tools/verify-proof.mjs --test

# 4) Postman：导入集合 + 环境文件，选「IPR.RED · 本地 Mock」，按 01 → 13 顺序 Send
#    postman/ipr-red-publish-to-prove.postman_collection.json
#    postman/ipr-red-local-mock.postman_environment.json
```

打真实环境只换两个环境变量，任何一段代码都不用改：

```bash
IPR_BASE_URL=https://api.ipr.red/v1 IPR_TOKEN=xxx node examples/quickstart.mjs
```

---

## 仓库结构

```text
.
├── openapi.yaml                 OpenAPI 3.0.3 契约（12 paths / 13 operations / 29 schemas）
├── prompts.yaml                 AI 双引擎 System Prompt 配置（创作体检 + 点子陪练）
├── mock-server.js               零依赖本地 Mock Server（仅监听 127.0.0.1）
├── fixtures/                    样例数据：18 份业务响应 + 11 份错误响应 + routes.json + certificate.html
│   ├── routes.json              路由与场景清单（mock 的唯一配置来源）
│   └── errors/                  11 份错误响应样例
├── examples/
│   ├── ipr-client.mjs           零依赖 JS 客户端（13 个方法 + waitForAnchored 轮询）
│   └── quickstart.mjs           端到端调用脚本（13 个接口）
├── postman/
│   ├── ipr-red-publish-to-prove.postman_collection.json   Collection v2.1
│   └── ipr-red-local-mock.postman_environment.json        配套环境
├── tools/build-postman.mjs      集合生成器（改完 fixtures 一键重生成）
├── tools/check-links.mjs        文档坏链检查（零依赖）
├── tools/verify-proof.mjs       协议 v0.1 独立验算工具（Merkle 证明 / 证书 / txid，零依赖）
├── tools/validate_openapi.py    OpenAPI / fixtures 校验（CI 用）
├── test/smoke.test.mjs          冒烟测试（node:test，零依赖）
├── test/merkle.test.mjs         Merkle / OP_RETURN 协议测试（含文档测试向量）
├── package.json                 npm scripts（mock / test / check / check:links）
├── .github/workflows/ci.yml     CI：语法检查 + 测试 + 坏链 + OpenAPI + newman
├── CODE_OF_CONDUCT.md / SECURITY.md / CONTRIBUTING.md
├── docs/                        公开文档（见上方文档地图）
│   ├── generated-images/        Logo 设计稿原图（16 张）
│   └── ...
├── LICENSE                      Apache-2.0（代码与接口契约）
└── LICENSE-DOCS                 CC BY-SA 4.0（文档与样例）
```

---

## 接口一览（13 个）

| # | 方法 | 路径 | 鉴权 | 作用 |
|---|---|---|---|---|
| 01 | POST | `/uploads` | 需登录 | 申请文件直传凭证 |
| 02 | POST | `/works` | 需登录 | 提交作品，进入审核 |
| 03 | GET | `/works` | 需登录 | 我的作品列表 |
| 04 | GET | `/works/{id}` | 需登录 | 作品详情 |
| 05 | GET | `/works/{id}/status` | 需登录 | 轻量状态（30 秒轮询） |
| 06 | GET | `/works/{id}/certificate` | 需登录 | 证书 JSON |
| 07 | GET | `/works/{id}/certificate.html` | 需登录 | 离线证书 HTML（`text/html`，非 JSON） |
| 08 | POST | `/works/{id}/takedown` | 需登录 | 作者申请下架（公开页 410，链上保留） |
| 09 | GET | `/public/works/{slug}` | 免登录 | 公开页数据 |
| 10 | POST | `/verify` | 免登录 | 独立验证（`content` / `hash` / `cert_no` 三选一） |
| 11 | POST | `/reports` | 需登录 | 举报内容 |
| 12 | POST | `/orders` | 需登录 | 创建订单（金额单位：分） |
| 13 | GET | `/anchor/batches/{id}` | 免登录 | 批次详情（Merkle 根 / txid / 区块高度） |

- **状态机**：`draft → reviewing → queued → broadcasting → anchored`，旁路 `rejected / failed / takedown`
- **统一错误**：`{ "error": { "code", "message", "details?", "request_id" } }`，13 个业务错误码见 [`docs/api-examples.md`](docs/api-examples.md) 第 14 节
- **示例数据**：全仓库统一用 `w_7f3a91c2` / `work-8f3a91` / `IPR-20261219-8F3A9C21` / `b_20261219_1` / 区块 `871533`

---

## 本地 Mock Server

```bash
node mock-server.js                     # 默认 http://127.0.0.1:8787/v1
PORT=9000 node mock-server.js           # 换端口
MOCK_DELAY_MS=300 node mock-server.js   # 每条响应延迟 300ms（模拟慢网）
MOCK_LOG=0 node mock-server.js          # 关闭逐条请求日志
```

| 环境变量 | 默认 | 说明 |
|---|---|---|
| `PORT` | `8787` | 监听端口（仅 `127.0.0.1`） |
| `MOCK_DELAY_MS` | `0` | 响应延迟（毫秒） |
| `MOCK_LOG` | 开 | 设为 `0` 关闭日志 |

- `GET http://127.0.0.1:8787/` → 服务信息 + 全部接口与可用场景
- `GET http://127.0.0.1:8787/__health` → `{ "ok": true, "routes": 13, "basePath": "/v1" }`
- 只接受 `/v1` 前缀；mock **不校验**请求体与 token，合法以 `openapi.yaml` 为准。

### 场景切换（两种方式）

```bash
# A) 查询参数
curl "http://127.0.0.1:8787/v1/works/w_7f3a91c2/status?scenario=reviewing" \
  -H "Authorization: Bearer dev-token"

# B) 请求头（Postman / 客户端更顺手）
curl -X POST "http://127.0.0.1:8787/v1/works" \
  -H "Authorization: Bearer dev-token" \
  -H "X-Mock-Scenario: quota-exceeded" \
  -H "Content-Type: application/json" -d '{}'
```

| 接口 | 可用场景 → 状态码 / 说明 |
|---|---|
| `POST /works` | `invalid` 400 · `slug-taken` 409 · `quota-exceeded` 402 · `hash-mismatch` 422 · `rate-limited` 429 · `chain-unavailable` 503 |
| `GET /works/:id` | `not-found` 404 |
| `GET /works/:id/status` | `reviewing` · `anchored` · `rejected` · `failed`（均 200，看响应体 `status`） |
| `GET /works/:id/certificate` | `receipt` 200（回执版，`txid=null`） |
| `POST /works/:id/takedown` | `forbidden` 403 |
| `GET /public/works/:slug` | `takedown` 410 |
| `POST /verify` | `match` · `mismatch` · `not-found`（均 200，看 `hash_matches` / `found`） |

- 响应头 `X-Mock-Scenario` / `X-Mock-Fixture` 标明命中的场景与数据文件。
- 未知场景返回 `400 INVALID_INPUT`，错误消息会列出该接口可选场景。

### 加一条新接口

1. 在 `fixtures/` 放样例 JSON；
2. 在 `fixtures/routes.json` 的 `routes` 里加一条（`method` / `path` / `summary` / `default` / `scenarios`）；
3. 重启 `node mock-server.js` 生效；
4. 同步 `openapi.yaml`，在 `tools/build-postman.mjs` 加请求后运行 `node tools/build-postman.mjs`。

---

## Postman 与 newman

1. 导入 `postman/ipr-red-publish-to-prove.postman_collection.json`；
2. 导入 `postman/ipr-red-local-mock.postman_environment.json` 并选中环境「IPR.RED · 本地 Mock」；
3. 按 `01 → 13` 顺序 Send（或 Runner 整组跑）。每个请求的 **Examples** 内置完整响应样例，**Tests** 带断言。

**自动捕获变量**（跑完自动写回集合变量，后面请求直接引用）：

| 请求 | 捕获/更新 |
|---|---|
| 01 上传凭证 | `fileId` |
| 02 提交作品 | `workId`、`slug`、`hash` |
| 05 轮询状态 | `batchId`、`txid` |

集合里另有一个 `99 · 异常场景（仅 mock 可用）` 文件夹（5 条：`402 / 409 / 422 / 429 / 503`），靠 `X-Mock-Scenario` 触发；打真实环境时跳过即可。

```bash
# 安装（任选）
npm install -g newman

# 另开终端先起 mock，再跑完整集合
newman run postman/ipr-red-publish-to-prove.postman_collection.json \
  -e postman/ipr-red-local-mock.postman_environment.json

# mock 不在 8787 端口时覆盖 baseUrl
newman run postman/ipr-red-publish-to-prove.postman_collection.json \
  -e postman/ipr-red-local-mock.postman_environment.json \
  --env-var baseUrl=http://127.0.0.1:9000/v1
```

当前基线：**18 个请求（13 主接口 + 5 异常场景）、37 条断言、0 失败**，退出码 0，可直接接 CI。

---

## fixtures 与生成器

- `fixtures/` 是唯一数据源：mock 直接读取；Postman 的 Examples 与 `openapi.yaml` 的示例值都与它对齐。
- **29 份响应样例**（18 业务 + 11 错误）全部通过 `openapi.yaml` schema 校验；另有 `routes.json` 路由清单与 `fixtures/certificate.html` 离线证书样本。
- 改数据只改 `fixtures/`，然后：

```bash
node tools/build-postman.mjs
# 已生成: postman/ipr-red-publish-to-prove.postman_collection.json
# 已生成: postman/ipr-red-local-mock.postman_environment.json
# 文件夹: 9 | 请求总数: 18 | 主接口: 13 | 异常场景: 5
```

---

## 自检清单

```bash
# ① 语法检查 + 冒烟测试 + 文档坏链（零依赖，需 Node 18+）
npm run check
npm test                # mock 畸形 URL 400 不崩溃 / quickstart 端到端 / fixtures 完整性
npm run check:links

# ② OpenAPI 与 fixtures 校验（需 pip install pyyaml openapi-spec-validator jsonschema）
python3 tools/validate_openapi.py

# ③ Postman 集合（mock 在跑）→ 期望：18 requests / 37 assertions / 0 failures
node mock-server.js &
newman run postman/ipr-red-publish-to-prove.postman_collection.json \
  -e postman/ipr-red-local-mock.postman_environment.json
```

CI（`.github/workflows/ci.yml`）在每次 push / PR 时自动执行以上全部检查。

---

## 常见坑

| 现象 | 原因 / 处理 |
|---|---|
| `certificate.html` 用 JSON 封装调用报解析错 | 该接口返回 `text/html`；用 `fetch`/`requests` 取原始文本或字节，`ipr-client.mjs` 的 `getCertificateHtml()` 已单独处理 |
| 打真实环境时 `quickstart.mjs` 第 08/09 步失败 | 真实环境下架后公开页应返回 410；脚本已改为先访问公开页（200）再下架，并对下架后的 410 做显式兼容 |
| 畸形路径（如 `%E0%A4%A`）导致 mock 崩溃 | v1.0.1 已修复：返回 `400 INVALID_INPUT`，进程不退出 |
| `Content-Disposition` 中文文件名乱码 | 必须按 RFC 5987 写成 `filename="ascii"; filename*=UTF-8''…`（mock 已是此写法） |
| 请求返回 `404` 且提示使用 `/v1` 前缀 | `IPR_BASE_URL` 漏了 `/v1` |
| `?scenario=xxx` 返回 `400` | 场景名写错，看响应里列出的可选场景或 `fixtures/routes.json` |
| Postman 里 `{{workId}}` 没替换 | 没先跑 02（捕获脚本在 02 的 Tests 里），或没选中本地 Mock 环境 |
| 打真实环境时 5 条异常场景全红 | 正常——`X-Mock-Scenario` 只对 mock 生效，跳过该文件夹 |
| 改了 `routes.json` 不生效 | 路由表启动时编译，重启 `node mock-server.js` |

---

## 开源许可

| 范围 | 许可 |
|---|---|
| `mock-server.js`、`examples/`、`tools/`，以及 `openapi.yaml` 所描述的接口契约与 schema | **Apache License 2.0** — 见 [`LICENSE`](LICENSE) |
| `README.md`、`CONTRIBUTING.md`、`docs/`、`fixtures/`、Postman 集合内的示例数据 | **CC BY-SA 4.0** — 见 [`LICENSE-DOCS`](LICENSE-DOCS) |

- 「IPR.RED」名称与标识不随代码许可授权（商标权保留）；引用本项目的衍生展示请注明来源。
- 贡献即表示同意以对应许可发布。本仓库早期**不要求 CLA**，采用 **DCO**（`git commit -s`）。详见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

---

## 参与贡献

- **规范 / 接口变更**：先开 Issue 说清楚问题，再提 PR；接口字段改动必须同步 `openapi.yaml`、`fixtures/` 与 `docs/api-examples.md`。
- **认证边界**：`openapi.yaml` 的 `bearerAuth` 只说明「持 token 调用」，注册 / 登录 / token 签发接口属于 v0.2 范围（本地 mock 使用固定开发 token `dev-mgxux`）。
- **行为准则**：参与即表示同意 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)；安全问题请按 [`SECURITY.md`](SECURITY.md) 私密报告。
- **不要提交**：真实用户数据、token / 密钥、真实个人信息（fixtures 一律用虚构示例）。
- **安全披露**：请走 GitHub 仓库 Security → Report a vulnerability 私密报告，不要公开贴细节。
- 更多见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

---

## 姊妹运动

- **域名革命** `dnr.pub`：破除「只有 .com 才正规」的成见，多后缀平权 —— 思想体系见 [`docs/manifesto-domain-revolution.html`](docs/manifesto-domain-revolution.html)
- **知识产权革命** `ipr.red`：把「权威授予」改写为「共识 + 数学信用」—— 见 [`docs/manifesto-ipr-revolution.html`](docs/manifesto-ipr-revolution.html) 与 [`docs/cep-charter-and-standard-v0.1.html`](docs/cep-charter-and-standard-v0.1.html)

> **我存在，故我确权。** 本仓库就是这句话的第一行代码。
