#!/usr/bin/env node
/**
 * 从 fixtures/ 生成 Postman Collection v2.1 + 本地 Mock 环境文件。
 * 用法：node tools/build-postman.mjs
 * 输出：postman/ipr-red-publish-to-prove.postman_collection.json
 *       postman/ipr-red-local-mock.postman_environment.json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const FIX = path.join(ROOT, "fixtures");
const OUT_DIR = path.join(ROOT, "postman");

const STATUS_TEXT = {
  200: "OK", 201: "Created", 400: "Bad Request", 402: "Payment Required",
  409: "Conflict", 422: "Unprocessable Entity", 429: "Too Many Requests",
  503: "Service Unavailable",
};

function fixtureBody(rel) {
  const p = path.join(FIX, rel);
  const raw = fs.readFileSync(p, "utf8");
  return rel.endsWith(".json") ? JSON.stringify(JSON.parse(raw), null, 2) + "\n" : raw;
}

function urlFor(p, query) {
  const qs = (query || []).map((q) => `${q.key}=${q.value}`).join("&");
  const raw = `{{baseUrl}}${p}${qs ? "?" + qs : ""}`;
  const u = { raw, host: ["{{baseUrl}}"], path: p.replace(/^\//, "").split("/") };
  if (query && query.length) u.query = query;
  return u;
}

function makeExample({ name, req, status, fixture, contentType, headers }) {
  const isHtml = fixture.endsWith(".html");
  return {
    name,
    originalRequest: {
      method: req.method,
      header: req.header,
      body: req.body,
      url: req.url,
    },
    status: STATUS_TEXT[status] || String(status),
    code: status,
    _postman_previewlanguage: isHtml ? "html" : "json",
    header: [
      { key: "Content-Type", value: contentType || (isHtml ? "text/html; charset=utf-8" : "application/json; charset=utf-8") },
      ...(headers || []).map(([key, value]) => ({ key, value })),
    ],
    body: fixtureBody(fixture),
  };
}

function makeRequest(spec) {
  const header = [
    ...(spec.body !== undefined ? [{ key: "Content-Type", value: "application/json" }] : []),
    ...(spec.headers || []).map(([key, value]) => ({ key, value })),
  ];
  const req = {
    method: spec.method,
    header,
    ...(spec.auth === false ? { auth: { type: "noauth" } } : {}),
    ...(spec.body !== undefined ? {
      body: {
        mode: "raw",
        raw: JSON.stringify(spec.body, null, 2),
        options: { raw: { language: "json" } },
      },
    } : {}),
    url: urlFor(spec.path, spec.query),
    description: spec.description || "",
  };

  const events = [
    {
      listen: "test",
      script: {
        type: "text/javascript",
        exec: [
          `pm.test("状态码 ${spec.expect}", function () {`,
          `  pm.response.to.have.status(${spec.expect});`,
          `});`,
          ...(spec.tests || []),
        ],
      },
    },
  ];

  return {
    name: spec.name,
    event: events,
    request: req,
    response: (spec.examples || []).map((ex) => makeExample({ ...ex, req })),
  };
}

const folders = [
  {
    name: "01 · 上传",
    description: "文件作品的直传凭证",
    item: [
      makeRequest({
        name: "01 申请文件直传凭证 · POST /uploads",
        method: "POST", path: "/uploads", expect: 201,
        description: "申请对象存储直传凭证；上传完成后拿 file_id 去 POST /works。",
        body: { filename: "design-draft.pdf", content_type: "application/pdf", size_bytes: 1048576 },
        examples: [{ name: "201 凭证创建成功", status: 201, fixture: "upload-ticket.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("返回 file_id 与 upload_url", function () {`,
          `  pm.expect(j.file_id).to.match(/^f_/);`,
          `  pm.expect(j.upload_url).to.be.a("string");`,
          `  pm.expect(j.expires_at).to.be.a("string");`,
          `});`,
          `pm.collectionVariables.set("fileId", j.file_id);`,
        ],
      }),
    ],
  },
  {
    name: "02 · 作品",
    description: "提交、列表、详情、轮询状态、下架",
    item: [
      makeRequest({
        name: "02 提交作品并进入审核 · POST /works",
        method: "POST", path: "/works", expect: 201,
        description: "文本作品带 content_text；文件作品带 file_id（先调 01）。提交即返回指纹与 reviewing。",
        body: {
          title: "论共识确权：从「盖章」到「见证」",
          author: "林远",
          type: "text",
          visibility: "public",
          content_text: "权利不是被授予的，而是被见证的。……",
          file_id: null,
          agree_terms: true,
        },
        examples: [
          { name: "201 已受理（reviewing）", status: 201, fixture: "work-created.json" },
          { name: "409 二级域名被占用", status: 409, fixture: "errors/slug-taken.json" },
        ],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("返回作品 ID、slug 与 64 位指纹", function () {`,
          `  pm.expect(j.id).to.match(/^w_/);`,
          `  pm.expect(j.slug).to.be.a("string");`,
          `  pm.expect(j.hash).to.match(/^[0-9a-f]{64}$/);`,
          `});`,
          `pm.collectionVariables.set("workId", j.id);`,
          `pm.collectionVariables.set("slug", j.slug);`,
          `pm.collectionVariables.set("hash", j.hash);`,
        ],
      }),
      makeRequest({
        name: "03 我的作品列表 · GET /works",
        method: "GET", path: "/works", expect: 200,
        description: "支持 status / page / page_size（默认 20，最大 100）；status 可按需填 reviewing / anchored 等。",
        query: [
          { key: "page", value: "1" },
          { key: "page_size", value: "20" },
        ],
        examples: [{ name: "200 作品列表", status: 200, fixture: "work-list.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("返回 items 数组与 total", function () {`,
          `  pm.expect(j.items).to.be.an("array");`,
          `  pm.expect(j.total).to.be.a("number");`,
          `});`,
        ],
      }),
      makeRequest({
        name: "04 作品详情 · GET /works/{id}",
        method: "GET", path: "/works/{{workId}}", expect: 200,
        description: "含正文、元数据与页面地址。",
        examples: [{ name: "200 作品详情", status: 200, fixture: "work-detail.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("返回当前作品详情", function () {`,
          `  pm.expect(j.id).to.be.a("string");`,
          `  pm.expect(j.status).to.be.a("string");`,
          `});`,
        ],
      }),
      makeRequest({
        name: "05 轮询轻量状态 · GET /works/{id}/status",
        method: "GET", path: "/works/{{workId}}/status", expect: 200,
        description: "前端每 30 秒一次。mock 可用 ?scenario=reviewing|anchored|rejected|failed 切换。",
        examples: [
          { name: "200 已确认（anchored）", status: 200, fixture: "work-status-anchored.json" },
          { name: "200 审核中（reviewing）", status: 200, fixture: "work-status-reviewing.json" },
          { name: "200 审核未通过（rejected）", status: 200, fixture: "work-status-rejected.json" },
          { name: "200 上链失败重试中（failed）", status: 200, fixture: "work-status-failed.json" },
        ],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("status 属于状态机枚举", function () {`,
          `  pm.expect(["draft","reviewing","rejected","queued","broadcasting","anchored","failed","takedown"]).to.include(j.status);`,
          `});`,
          `if (j.anchor && j.anchor.txid) {`,
          `  pm.collectionVariables.set("batchId", j.anchor.batch_id);`,
          `  pm.collectionVariables.set("txid", j.anchor.txid);`,
          `}`,
        ],
      }),
    ],
  },
  {
    name: "03 · 证书",
    description: "机器可读证书与离线 HTML 证书",
    item: [
      makeRequest({
        name: "06 证书 JSON · GET /works/{id}/certificate",
        method: "GET", path: "/works/{{workId}}/certificate", expect: 200,
        description: "未锚定时返回回执版（anchor.txid 为 null）。",
        examples: [
          { name: "200 正式版证书", status: 200, fixture: "certificate.json" },
          { name: "200 回执版证书（未锚定）", status: 200, fixture: "certificate-receipt.json" },
        ],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("证书字段完整", function () {`,
          `  pm.expect(j.cert_no).to.match(/^IPR-/);`,
          `  pm.expect(j.hash.algo).to.eql("sha256");`,
          `  pm.expect(j.hash.value).to.match(/^[0-9a-f]{64}$/);`,
          `});`,
        ],
      }),
      makeRequest({
        name: "07 离线证书 HTML · GET /works/{id}/certificate.html",
        method: "GET", path: "/works/{{workId}}/certificate.html", expect: 200,
        description: "返回自包含离线证书文件，Content-Disposition: attachment。",
        examples: [{ name: "200 离线证书 HTML", status: 200, fixture: "certificate.html" }],
        tests: [
          `pm.test("返回 HTML 附件", function () {`,
          `  pm.expect(pm.response.headers.get("Content-Type")).to.include("text/html");`,
          `  pm.expect(pm.response.headers.get("Content-Disposition")).to.include("attachment");`,
          `});`,
          `pm.test("证书正文含存证信息", function () {`,
          `  pm.expect(pm.response.text()).to.include("存证证书");`,
          `  pm.expect(pm.response.text()).to.include("IPR-20261219-8F3A9C21");`,
          `});`,
        ],
      }),
    ],
  },
  {
    name: "04 · 下架",
    description: "作者申请下架",
    item: [
      makeRequest({
        name: "08 作者申请下架 · POST /works/{id}/takedown",
        method: "POST", path: "/works/{{workId}}/takedown", expect: 200,
        description: "下架后公开页 410，链上指纹与记录保留（锚定不可撤销）。",
        body: { reason: "本人决定不再公开展示" },
        examples: [{ name: "200 已下架", status: 200, fixture: "takedown-response.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("状态为 takedown 且链上记录保留", function () {`,
          `  pm.expect(j.status).to.eql("takedown");`,
          `  pm.expect(j.chain_preserved).to.eql(true);`,
          `});`,
        ],
      }),
    ],
  },
  {
    name: "05 · 公开",
    description: "免登录的公开页数据",
    item: [
      makeRequest({
        name: "09 公开页数据 · GET /public/works/{slug}",
        method: "GET", path: "/public/works/{{slug}}", expect: 200, auth: false,
        description: "免登录。已下架时返回 410（mock 可加 ?scenario=takedown）。",
        examples: [{ name: "200 公开作品", status: 200, fixture: "public-work.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("公开字段齐全", function () {`,
          `  pm.expect(j.title).to.be.a("string");`,
          `  pm.expect(j.hash).to.match(/^[0-9a-f]{64}$/);`,
          `  pm.expect(j.anchored).to.be.a("boolean");`,
          `});`,
        ],
      }),
    ],
  },
  {
    name: "06 · 验证",
    description: "独立核验内容 / 指纹 / 证书号",
    item: [
      makeRequest({
        name: "10 独立验证 · POST /verify",
        method: "POST", path: "/verify", expect: 200, auth: false,
        description: "body 传 content、hash、cert_no 三者之一。",
        body: { content: "权利不是被授予的，而是被见证的。……" },
        examples: [
          { name: "200 匹配且已上链", status: 200, fixture: "verify-match.json" },
          { name: "200 内容被改动（hash_matches=false）", status: 200, fixture: "verify-mismatch.json" },
          { name: "200 查无此存证", status: 200, fixture: "verify-not-found.json" },
        ],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("返回 found / hash_matches / anchored", function () {`,
          `  pm.expect(j.found).to.be.a("boolean");`,
          `  pm.expect(j.hash_matches).to.be.a("boolean");`,
          `  pm.expect(j.anchored).to.be.a("boolean");`,
          `});`,
        ],
      }),
    ],
  },
  {
    name: "07 · 受理",
    description: "举报与订单",
    item: [
      makeRequest({
        name: "11 举报内容 · POST /reports",
        method: "POST", path: "/reports", expect: 201,
        description: "reason: copyright | illegal | other；48 小时内处理。",
        body: { work_id: "w_7f3a91c2", reason: "copyright", detail: "该作品疑似抄袭本人已发布文章" },
        examples: [{ name: "201 已受理", status: 201, fixture: "report-created.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("返回 report_id 且状态 received", function () {`,
          `  pm.expect(j.report_id).to.be.a("string");`,
          `  pm.expect(j.status).to.eql("received");`,
          `});`,
        ],
      }),
      makeRequest({
        name: "12 创建订单 · POST /orders",
        method: "POST", path: "/orders", expect: 201,
        description: "plan: single | creator | org；amount 单位为分。",
        body: { plan: "creator", amount: 9900 },
        examples: [{ name: "201 订单已创建", status: 201, fixture: "order-created.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("返回订单号与支付参数", function () {`,
          `  pm.expect(j.order_id).to.match(/^o_/);`,
          `  pm.expect(j.amount).to.be.a("number");`,
          `});`,
        ],
      }),
    ],
  },
  {
    name: "08 · 上链",
    description: "批次与 Merkle 根（公开可查）",
    item: [
      makeRequest({
        name: "13 批次详情 · GET /anchor/batches/{id}",
        method: "GET", path: "/anchor/batches/{{batchId}}", expect: 200, auth: false,
        description: "免登录。返回 Merkle 根、txid、区块高度、条目数。",
        examples: [{ name: "200 批次信息", status: 200, fixture: "anchor-batch.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("批次字段完整", function () {`,
          `  pm.expect(j.merkle_root).to.match(/^[0-9a-f]{64}$/);`,
          `  pm.expect(j.item_count).to.be.a("number");`,
          `});`,
        ],
      }),
    ],
  },
  {
    name: "99 · 异常场景（仅 mock 可用）",
    description: "通过请求头 X-Mock-Scenario 触发各类错误响应；真实环境会忽略该头。",
    item: [
      makeRequest({
        name: "E1 402 额度用尽 · QUOTA_EXCEEDED",
        method: "POST", path: "/works", expect: 402,
        headers: [["X-Mock-Scenario", "quota-exceeded"]],
        body: { title: "额度用尽示例", author: "林远", type: "text", visibility: "public", content_text: "……", file_id: null, agree_terms: true },
        examples: [{ name: "402 额度用尽", status: 402, fixture: "errors/quota-exceeded.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("错误码为 QUOTA_EXCEEDED", function () {`,
          `  pm.expect(j.error.code).to.eql("QUOTA_EXCEEDED");`,
          `});`,
        ],
      }),
      makeRequest({
        name: "E2 409 二级域名被占用 · SLUG_TAKEN",
        method: "POST", path: "/works", expect: 409,
        headers: [["X-Mock-Scenario", "slug-taken"]],
        body: { title: "域名冲突示例", author: "林远", type: "text", visibility: "public", content_text: "……", file_id: null, slug: "work-8f3a91", agree_terms: true },
        examples: [{ name: "409 域名被占用", status: 409, fixture: "errors/slug-taken.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("错误码为 SLUG_TAKEN 且给出建议", function () {`,
          `  pm.expect(j.error.code).to.eql("SLUG_TAKEN");`,
          `  pm.expect(j.error.details.suggest).to.be.a("string");`,
          `});`,
        ],
      }),
      makeRequest({
        name: "E3 422 指纹不一致 · HASH_MISMATCH",
        method: "POST", path: "/works", expect: 422,
        headers: [["X-Mock-Scenario", "hash-mismatch"]],
        body: { title: "指纹不一致示例", author: "林远", type: "text", visibility: "public", content_text: "……", file_id: null, agree_terms: true },
        examples: [{ name: "422 指纹不一致", status: 422, fixture: "errors/hash-mismatch.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("错误码为 HASH_MISMATCH", function () {`,
          `  pm.expect(j.error.code).to.eql("HASH_MISMATCH");`,
          `});`,
        ],
      }),
      makeRequest({
        name: "E4 429 限流 · RATE_LIMITED",
        method: "POST", path: "/works", expect: 429,
        headers: [["X-Mock-Scenario", "rate-limited"]],
        body: { title: "限流示例", author: "林远", type: "text", visibility: "public", content_text: "……", file_id: null, agree_terms: true },
        examples: [{ name: "429 限流", status: 429, fixture: "errors/rate-limited.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("错误码为 RATE_LIMITED 且带 Retry-After", function () {`,
          `  pm.expect(j.error.code).to.eql("RATE_LIMITED");`,
          `  pm.expect(pm.response.headers.get("Retry-After")).to.be.a("string");`,
          `});`,
        ],
      }),
      makeRequest({
        name: "E5 503 上链不可用 · CHAIN_UNAVAILABLE",
        method: "POST", path: "/works", expect: 503,
        headers: [["X-Mock-Scenario", "chain-unavailable"]],
        body: { title: "上链不可用示例", author: "林远", type: "text", visibility: "public", content_text: "……", file_id: null, agree_terms: true },
        examples: [{ name: "503 上链服务不可用", status: 503, fixture: "errors/chain-unavailable.json" }],
        tests: [
          `const j = pm.response.json();`,
          `pm.test("错误码为 CHAIN_UNAVAILABLE", function () {`,
          `  pm.expect(j.error.code).to.eql("CHAIN_UNAVAILABLE");`,
          `});`,
        ],
      }),
    ],
  },
];

const collection = {
  info: {
    _postman_id: "6f3a9c21-7f3a-4c2e-9b1d-8f3a91c2a1b2",
    name: "IPR.RED 发布即存证 API",
    description: [
      "《发布即存证》13 个接口的 Postman 调用集合（Collection v2.1）。",
      "",
      "使用步骤：",
      "1. 启动 mock：在项目根目录运行 `node mock-server.js`（默认 http://127.0.0.1:8787/v1）；",
      "2. 导入本集合 + 环境文件 `ipr-red-local-mock.postman_environment.json`，选择该环境；",
      "3. 按编号 01 → 13 顺序发送即可；`workId` / `slug` / `batchId` 会被前序请求自动写入变量；",
      "4. 公开接口（09/10/13）不需 token，已在请求级设为 noauth。",
      "",
      "场景切换（仅 mock）：?scenario=reviewing|rejected|failed|receipt|takedown，或请求头 X-Mock-Scenario。",
      "真实环境：把环境变量 baseUrl 改为 https://api.ipr.red/v1，token 改成真实 Bearer token。",
    ].join("\n"),
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  auth: {
    type: "bearer",
    bearer: [{ key: "token", value: "{{token}}", type: "string" }],
  },
  variable: [
    { key: "baseUrl", value: "http://127.0.0.1:8787/v1", type: "string" },
    { key: "token", value: "dev-token", type: "string" },
    { key: "workId", value: "w_7f3a91c2", type: "string" },
    { key: "slug", value: "work-8f3a91", type: "string" },
    { key: "batchId", value: "b_20261219_1", type: "string" },
    { key: "certNo", value: "IPR-20261219-8F3A9C21", type: "string" },
    { key: "fileId", value: "f_3d2c1b0a", type: "string" },
  ],
  item: folders,
};

const environment = {
  id: "8f3a91c2-2c3d-4e5f-a6b7-c8d9e0f1a2b3",
  name: "IPR.RED · 本地 Mock",
  values: [
    { key: "baseUrl", value: "http://127.0.0.1:8787/v1", type: "default", enabled: true },
    { key: "token", value: "dev-token", type: "default", enabled: true },
  ],
  _postman_variable_scope: "environment",
};

fs.mkdirSync(OUT_DIR, { recursive: true });
const outCollection = path.join(OUT_DIR, "ipr-red-publish-to-prove.postman_collection.json");
const outEnv = path.join(OUT_DIR, "ipr-red-local-mock.postman_environment.json");
fs.writeFileSync(outCollection, JSON.stringify(collection, null, 2) + "\n", "utf8");
fs.writeFileSync(outEnv, JSON.stringify(environment, null, 2) + "\n", "utf8");

const count = (items) => items.reduce((n, it) => n + (it.item ? count(it.item) : 1), 0);
const mainFolders = folders.slice(0, 8);
console.log("已生成:", path.relative(ROOT, outCollection));
console.log("已生成:", path.relative(ROOT, outEnv));
console.log("文件夹:", folders.length, "| 请求总数:", count(folders), "| 主接口:", count(mainFolders), "| 异常场景:", count(folders.slice(8)));
