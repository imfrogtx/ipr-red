# IPR.RED 发布即存证 · API 调用示例（13 个接口）

> 配套文件：`openapi.yaml`（OpenAPI 3.0.3）· `examples/ipr-client.mjs`（JS 客户端）· `examples/quickstart.mjs`（端到端脚本）· `fixtures/`（示例数据）· `mock-server.js`（本地 mock）
>
> 约定：示例数据统一使用 `w_7f3a91c2` / `work-8f3a91` / `IPR-20261219-8F3A9C21` / `b_20261219_1` / 区块 `871533`，与 `fixtures/` 完全一致。

## 0. 通用约定

| 项 | 说明 |
|---|---|
| Base URL | 本地 mock：`http://127.0.0.1:8787/v1`；线上：`https://api.ipr.red/v1` |
| 认证 | `Authorization: Bearer <token>`；标「免登录」的接口不带 |
| 请求体 | `Content-Type: application/json`（`/certificate.html` 除外，返回 `text/html`） |
| 时间格式 | ISO 8601 带时区，如 `2026-12-19T18:31:02+08:00` |
| 金额 | 单位「分」：`9900` = ¥99.00 |
| 错误响应 | 统一 `{ "error": { "code", "message", "details?", "request_id" } }`，见第 14 节 |

### 环境变量（示例默认值）

```bash
export IPR_BASE_URL=http://127.0.0.1:8787/v1
export IPR_TOKEN=dev-token
```

### JavaScript：封装一个最小的 api()

```js
const BASE = process.env.IPR_BASE_URL || 'http://127.0.0.1:8787/v1';
const TOKEN = process.env.IPR_TOKEN || 'dev-token';

async function api(method, path, body, { auth = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) headers.Authorization = `Bearer ${TOKEN}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = data.error || {};
    throw Object.assign(new Error(e.message || `HTTP ${res.status}`), {
      status: res.status, code: e.code, requestId: e.request_id,
    });
  }
  return data;
}
```

> 更省事的话直接用 `examples/ipr-client.mjs`：`new IprClient({ baseUrl, token })`，13 个方法一一对应（`createUploadTicket` / `createWork` / `listWorks` / `getWork` / `getWorkStatus` / `getCertificate` / `getCertificateHtml` / `takedownWork` / `getPublicWork` / `verify` / `createReport` / `createOrder` / `getAnchorBatch`），并带 `waitForAnchored()` 轮询助手。下文 JS 示例以客户端方法为主。

### Python：封装一个最小的 api()

```python
import os, time, requests

BASE = os.environ.get("IPR_BASE_URL", "http://127.0.0.1:8787/v1")
TOKEN = os.environ.get("IPR_TOKEN", "dev-token")
auth = {"Authorization": f"Bearer {TOKEN}"}
auth_j = {**auth, "Content-Type": "application/json"}

def api(method, path, headers=None, **kw):
    r = requests.request(method, f"{BASE}{path}", headers=headers or auth, timeout=15, **kw)
    r.raise_for_status()
    return r.json()
```

### 接口总览

| # | 方法 | 路径 | 鉴权 | 作用 |
|---|---|---|---|---|
| 01 | POST | `/uploads` | 需登录 | 申请文件直传凭证 |
| 02 | POST | `/works` | 需登录 | 提交作品，进入审核 |
| 03 | GET | `/works` | 需登录 | 我的作品列表 |
| 04 | GET | `/works/{id}` | 需登录 | 作品详情 |
| 05 | GET | `/works/{id}/status` | 需登录 | 轻量状态（轮询） |
| 06 | GET | `/works/{id}/certificate` | 需登录 | 证书 JSON |
| 07 | GET | `/works/{id}/certificate.html` | 需登录 | 离线证书 HTML |
| 08 | POST | `/works/{id}/takedown` | 需登录 | 作者申请下架 |
| 09 | GET | `/public/works/{slug}` | 免登录 | 公开页数据 |
| 10 | POST | `/verify` | 免登录 | 独立验证 |
| 11 | POST | `/reports` | 需登录 | 举报内容 |
| 12 | POST | `/orders` | 需登录 | 创建订单 |
| 13 | GET | `/anchor/batches/{id}` | 免登录 | 批次详情（上链证明） |

---

## 01 申请文件直传凭证 `POST /uploads`

文件作品先申请直传凭证，把文件直传对象存储（不经过业务服务器）；拿到 `file_id` 后再去 `POST /works`。**文本作品不需要这一步。**

请求字段：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| filename | string | 是 | 原始文件名 |
| content_type | string | 是 | MIME 类型，如 `application/pdf` |
| size_bytes | integer | 是 | 文件字节数，用于前置限额判断 |

cURL：

```bash
curl -X POST "$BASE/uploads" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"filename":"design-draft.pdf","content_type":"application/pdf","size_bytes":1048576}'
```

JavaScript（客户端）：

```js
const ticket = await client.createUploadTicket({
  filename: 'design-draft.pdf',
  content_type: 'application/pdf',
  size_bytes: 1048576,
});
// 直传对象存储（PUT），请求头按 ticket.upload_headers 携带
await fetch(ticket.upload_url, {
  method: ticket.upload_method,            // 'PUT'
  headers: ticket.upload_headers,          // { 'Content-Type': 'application/pdf' }
  body: fileBytes,
});
const fileId = ticket.file_id;             // 后续 POST /works 时带上
```

Python：

```python
ticket = api("POST", "/uploads", headers=auth_j, json={
    "filename": "design-draft.pdf",
    "content_type": "application/pdf",
    "size_bytes": 1048576,
})
# 直传：requests.put(ticket["upload_url"], data=open("design-draft.pdf", "rb"),
#                   headers=ticket.get("upload_headers"))
file_id = ticket["file_id"]
```

201 响应：

```json
{
  "file_id": "f_3d2c1b0a",
  "upload_url": "https://oss.ipr.red/upload/f_3d2c1b0a?sign=demo-signature",
  "expires_at": "2026-12-19T18:35:31+08:00",
  "upload_method": "PUT",
  "upload_headers": { "Content-Type": "application/pdf" }
}
```

常见错误：`413 FILE_TOO_LARGE`、`415 UNSUPPORTED_TYPE`、`402 QUOTA_EXCEEDED`、`429 RATE_LIMITED`。凭证过期按 `expires_at` 重新申请。

---

## 02 提交作品并进入审核 `POST /works`

提交即返回指纹与 `reviewing` 状态，无需等上链。`content_text` 与 `file_id` **至少提供一个**。

| 字段 | 必填 | 说明 |
|---|---|---|
| title | 是 | 标题，≤200 字 |
| author | 是 | 署名，≤100 字 |
| type | 是 | `text` / `image` / `design` / `code` / `video` / `other` |
| visibility | 是 | `public` 公开展示；`private` 仅指纹公开、正文不落库 |
| content_text / file_id | 二选一 | 文本内容 / 上传凭证返回的文件 ID |
| slug | 否 | 自定义二级域名前缀，冲突返回 `409 SLUG_TAKEN` |
| agree_terms | 是 | 必须为 `true`（已同意用户协议与存证说明） |

cURL：

```bash
curl -X POST "$BASE/works" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "论共识确权：从「盖章」到「见证」",
    "author": "林远",
    "type": "text",
    "visibility": "public",
    "content_text": "权利不是被授予的，而是被见证的。……",
    "file_id": null,
    "agree_terms": true
  }'
```

JavaScript：

```js
const work = await client.createWork({
  title: '论共识确权：从「盖章」到「见证」',
  author: '林远',
  type: 'text',                 // text | image | design | code | video | other
  visibility: 'public',         // public | private
  content_text: '权利不是被授予的，而是被见证的。……',
  file_id: null,
  agree_terms: true,
});
const workId = work.id;         // 'w_7f3a91c2'
const slug = work.slug;         // 'work-8f3a91'
```

Python：

```python
work = api("POST", "/works", headers=auth_j, json={
    "title": "论共识确权：从「盖章」到「见证」",
    "author": "林远",
    "type": "text",
    "visibility": "public",
    "content_text": "权利不是被授予的，而是被见证的。……",
    "file_id": None,
    "agree_terms": True,
})
work_id = work["id"]
```

201 响应：

```json
{
  "id": "w_7f3a91c2",
  "slug": "work-8f3a91",
  "addr": "work-8f3a91.ipr.red",
  "status": "reviewing",
  "hash": "8f3a9c21d4e5f60718293a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2bc21e",
  "created_at": "2026-12-19T18:20:31+08:00"
}
```

常见错误：`400 INVALID_INPUT`（`agree_terms` 不为 true、两样内容都没给）、`409 SLUG_TAKEN`、`422 HASH_MISMATCH`（前后端指纹不一致，直接拒收）、`402 QUOTA_EXCEEDED`、`429 RATE_LIMITED`、`503 CHAIN_UNAVAILABLE`（接受入队，稍后自动重试）。

**指纹规则**：文本按 UTF-8、仅做 `\r\n → \n` 归一，**不 trim、不改写**；文件按原始字节；客户端与服务端各算一次 SHA-256。

---

## 03 我的作品列表 `GET /works`

| 查询参数 | 默认 | 说明 |
|---|---|---|
| status | — | 按状态过滤（8 个枚举之一） |
| page | 1 | 页码 |
| page_size | 20 | 每页条数，最大 100 |

```bash
curl "$BASE/works?page=1&page_size=20" -H "Authorization: Bearer $TOKEN"
curl "$BASE/works?status=anchored&page=1&page_size=20" -H "Authorization: Bearer $TOKEN"
```

```js
const list = await client.listWorks({ page: 1, page_size: 20 });
// 可选：client.listWorks({ status: 'anchored', page: 1, page_size: 20 })
console.log(list.total, list.items.map(w => w.id));
```

```python
res = api("GET", "/works", params={"page": 1, "page_size": 20})
print(res["total"], [w["id"] for w in res["items"]])
```

200 响应（节选）：

```json
{
  "items": [
    { "id": "w_7f3a91c2", "title": "论共识确权：从「盖章」到「见证」", "status": "anchored", "hash": "8f3a…c21e" },
    { "id": "w_5a1b2c3d", "title": "《山海之间》摄影系列 · 第 7 组", "status": "anchored", "type": "image" }
  ],
  "page": 1,
  "page_size": 20,
  "total": 2
}
```

---

## 04 作品详情 `GET /works/{id}`

```bash
curl "$BASE/works/w_7f3a91c2" -H "Authorization: Bearer $TOKEN"
```

```js
const detail = await client.getWork(workId);
console.log(detail.title, detail.status, detail.page_url);
```

```python
detail = api("GET", f"/works/{work_id}")
print(detail["title"], detail["status"], detail.get("page_url"))
```

200 响应（节选）：

```json
{
  "id": "w_7f3a91c2",
  "title": "论共识确权：从「盖章」到「见证」",
  "author": "林远",
  "type": "text",
  "visibility": "public",
  "status": "anchored",
  "page_url": "https://work-8f3a91.ipr.red",
  "hash": "8f3a9c21d4e5f60718293a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2bc21e",
  "content_text": "权利不是被授予的，而是被见证的。……",
  "cert_no": "IPR-20261219-8F3A9C21",
  "review": { "result": "passed", "at": "2026-12-19T18:21:05+08:00" },
  "anchor": { "batch_id": "b_20261219_1", "txid": "b0a1c2…0123", "block_height": 871533, "confirmed_at": "2026-12-19T18:31:02+08:00" }
}
```

常见错误：`404 NOT_FOUND`（不存在或不属于当前账号）。

---

## 05 轮询用轻量状态 `GET /works/{id}/status`

只返回状态相关字段。前端 **每 30 秒轮询一次**，进入 `anchored`（或 `rejected`）后停止；`failed` 会自动重试，继续轮询即可。状态机：`draft → reviewing → queued → broadcasting → anchored`，旁路 `rejected / failed / takedown`。

```bash
curl "$BASE/works/w_7f3a91c2/status" -H "Authorization: Bearer $TOKEN"
# mock 切场景：?scenario=reviewing | rejected | failed
curl "$BASE/works/w_7f3a91c2/status?scenario=reviewing" -H "Authorization: Bearer $TOKEN"
```

```js
const st = await client.waitForAnchored(workId, {
  intervalMs: 30000,                    // 本地 mock 可传 50
  timeoutMs: 15 * 60 * 1000,
  onUpdate: s => console.log('...状态:', s.status),
});
console.log(st.status, st.anchor.block_height, st.page_url);
```

```python
def wait_for_anchored(work_id, interval=30):
    while True:
        st = api("GET", f"/works/{work_id}/status")
        if st["status"] == "anchored":
            return st
        if st["status"] == "rejected":
            raise RuntimeError((st.get("error") or {}).get("message", "审核未通过"))
        time.sleep(interval)

final = wait_for_anchored(work_id)
print(final["anchor"]["block_height"], final["page_url"])
```

200 响应（`anchored`）：

```json
{
  "id": "w_7f3a91c2",
  "status": "anchored",
  "review": { "result": "passed", "at": "2026-12-19T18:21:05+08:00" },
  "anchor": {
    "batch_id": "b_20261219_1",
    "txid": "b0a1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f90123",
    "block_height": 871533,
    "confirmed_at": "2026-12-19T18:31:02+08:00"
  },
  "page_url": "https://work-8f3a91.ipr.red",
  "error": null
}
```

`rejected` 时 `error` 为 `{ "code": "REVIEW_REJECTED", "message": "审核不通过：…" }`，`review.reason` 带具体原因；`failed` 时 `error.code = "CHAIN_UNAVAILABLE"`，`anchor.txid = null`，继续轮询即可。

---

## 06 证书 JSON（机器可读版）`GET /works/{id}/certificate`

未锚定时返回**回执版**（`anchor.txid` 为 `null`、`anchor.status = "pending"`）。

```bash
curl "$BASE/works/w_7f3a91c2/certificate" -H "Authorization: Bearer $TOKEN"
# mock 看回执版：?scenario=receipt
```

```js
const cert = await client.getCertificate(workId);
console.log(cert.cert_no, cert.hash.algo, cert.hash.value);
console.log(cert.anchor.chain, cert.anchor.block_height);
```

```python
cert = api("GET", f"/works/{work_id}/certificate")
print(cert["cert_no"], cert["hash"]["algo"], cert["hash"]["value"])
```

200 响应（节选）：

```json
{
  "cert_no": "IPR-20261219-8F3A9C21",
  "version": "1.0",
  "work": { "title": "论共识确权：从「盖章」到「见证」", "author": "林远", "type": "text" },
  "hash": { "algo": "sha256", "value": "8f3a9c21d4e5f60718293a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2bc21e" },
  "visibility": "public",
  "page_url": "https://work-8f3a91.ipr.red",
  "anchor": {
    "chain": "bitcoin",
    "txid": "b0a1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f90123",
    "block_height": 871533,
    "confirmed_at": "2026-12-19T18:31:02+08:00",
    "merkle_proof": [ { "position": "right", "hash": "…" } ]
  },
  "verify_url": "https://ipr.red/verify?cert=IPR-20261219-8F3A9C21"
}
```

> `merkle_proof` / `anchor.status` / `issued_at` 等完整字段以 `openapi.yaml#/components/schemas/Certificate` 与 `fixtures/certificate.json` 为准。

---

## 07 下载离线证书 HTML `GET /works/{id}/certificate.html`

自包含单文件 HTML，`Content-Disposition: attachment`；未锚定时返回回执版。断网、换电脑都能双击打开，内含验证步骤与区块浏览器链接。

> **注意**：该接口返回 `text/html` 而不是 JSON，**不要**走 `api()` 那类统一 JSON 解析。

```bash
curl -OJ "$BASE/works/w_7f3a91c2/certificate.html" \
  -H "Authorization: Bearer $TOKEN"
# 保存文件名形如 IPR.RED-存证证书-work-8f3a91.html
```

```js
const { filename, html } = await client.getCertificateHtml(workId);
// 浏览器保存：
const a = document.createElement('a');
a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
a.download = filename;
a.click();
URL.revokeObjectURL(a.href);
// Node 保存：await fs.writeFile(filename, html, 'utf8');
```

```python
r = requests.get(f"{BASE}/works/{work_id}/certificate.html", headers=auth, timeout=15)
r.raise_for_status()
with open("IPR.RED-存证证书.html", "wb") as f:
    f.write(r.content)
print(r.headers.get("Content-Disposition"))
```

200 响应头（节选）：

```http
Content-Type: text/html; charset=utf-8
Content-Disposition: attachment; filename="IPR.RED-cert-work-8f3a91.html"; filename*=UTF-8''IPR.RED-%E5%AD%98%E8%AF%81%E8%AF%81%E4%B9%A6-work-8f3a91.html
```

---

## 08 作者申请下架 `POST /works/{id}/takedown`

下架只撤公开页（公开页返回 `410`），**链上记录与指纹保留**——锚定不可撤销。

```bash
curl -X POST "$BASE/works/w_7f3a91c2/takedown" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"reason":"本人决定不再公开展示"}'
```

```js
const taken = await client.takedownWork(workId, '本人决定不再公开展示');
console.log(taken.status, taken.chain_preserved);   // takedown true
```

```python
taken = api("POST", f"/works/{work_id}/takedown", headers=auth_j,
            json={"reason": "本人决定不再公开展示"})
print(taken["status"], taken["chain_preserved"])
```

200 响应：

```json
{
  "id": "w_7f3a91c2",
  "status": "takedown",
  "takedown_at": "2026-12-19T18:40:12+08:00",
  "chain_preserved": true
}
```

常见错误：`403 FORBIDDEN`（非作者本人）、`404 NOT_FOUND`。

---

## 09 公开页数据（免登录）`GET /public/works/{slug}`

返回标题、作者、正文（仅 `public` 模式）、指纹、锚定状态、存证时间。已下架返回 `410`。

```bash
curl "$BASE/public/works/work-8f3a91"
# mock 看下架态：curl "$BASE/public/works/work-8f3a91?scenario=takedown"  → 410
```

```js
const pub = await client.getPublicWork('work-8f3a91');
console.log(pub.title, pub.anchored, pub.anchor.block_height);
```

```python
r = requests.get(f"{BASE}/public/works/{slug}", timeout=15)
if r.status_code == 410:
    raise RuntimeError("作品已下架")
pub = r.json()
print(pub["title"], pub["anchored"])
```

200 响应（节选）：

```json
{
  "title": "论共识确权：从「盖章」到「见证」",
  "author": "林远",
  "type": "text",
  "visibility": "public",
  "content_text": "权利不是被授予的，而是被见证的。……",
  "hash": "8f3a9c21d4e5f60718293a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2bc21e",
  "anchored": true,
  "anchor": { "batch_id": "b_20261219_1", "txid": "b0a1c2…0123", "block_height": 871533, "confirmed_at": "2026-12-19T18:31:02+08:00" },
  "issued_at": "2026-12-19T18:20:31+08:00",
  "page_url": "https://work-8f3a91.ipr.red",
  "cert_no": "IPR-20261219-8F3A9C21"
}
```

常见错误：`404 NOT_FOUND`（slug 不存在）、`410 GONE`（已下架）。

---

## 10 独立验证（免登录）`POST /verify`

传 `content`、`hash` 或 `cert_no` **三者之一**。传 `content` 时服务端先算 SHA-256 再比对。

```bash
# 传原文
curl -X POST "$BASE/verify" -H "Content-Type: application/json" \
  -d '{"content":"权利不是被授予的，而是被见证的。……"}'
# 或传指纹 / 证书号
curl -X POST "$BASE/verify" -H "Content-Type: application/json" \
  -d '{"hash":"8f3a9c21d4e5f60718293a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2bc21e"}'
```

```js
const result = await client.verify({ content: '权利不是被授予的，而是被见证的。……' });
// 也支持 client.verify('纯文本')、{ hash: '…' }、{ cert_no: 'IPR-20261219-8F3A9C21' }
console.log(result.found, result.hash_matches, result.anchored);
```

```python
result = requests.post(f"{BASE}/verify", timeout=15,
                       json={"content": "权利不是被授予的，而是被见证的。……"}).json()
print(result["found"], result["hash_matches"], result["anchored"])
```

200 响应（命中）：

```json
{
  "found": true,
  "hash_matches": true,
  "anchored": true,
  "block_height": 871533,
  "confirmed_at": "2026-12-19T18:31:02+08:00",
  "page_url": "https://work-8f3a91.ipr.red"
}
```

读结果：`found=false` 查无此存证；`hash_matches=false` 内容被改动过（状态仍是 200，业务判断）；`anchored=false` 已存证但还在等链上确认。mock 可用 `?scenario=mismatch` / `not-found` / `match`。

---

## 11 举报内容 `POST /reports`

`reason` 三选一：`copyright` / `illegal` / `other`；48 小时内处理。

```bash
curl -X POST "$BASE/reports" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"work_id":"w_7f3a91c2","reason":"copyright","detail":"该作品疑似抄袭本人已发布文章"}'
```

```js
const report = await client.createReport({
  work_id: workId,
  reason: 'copyright',          // copyright | illegal | other
  detail: '该作品疑似抄袭本人已发布文章',
});
console.log(report.report_id, report.status);   // received
```

```python
report = api("POST", "/reports", headers=auth_j, json={
    "work_id": work_id,
    "reason": "copyright",
    "detail": "该作品疑似抄袭本人已发布文章",
})
print(report["report_id"], report["status"])
```

201 响应：

```json
{ "report_id": "r_9f8e7d6c", "status": "received" }
```

---

## 12 创建订单 `POST /orders`

`amount` 单位为**分**。

| 字段 | 说明 |
|---|---|
| plan | `single` 单次 ¥9.9 / `creator` 创作者年费 ¥99 / `org` 机构年费 ¥999 |
| amount | 金额（分），`9900` = ¥99.00 |

```bash
curl -X POST "$BASE/orders" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"plan":"creator","amount":9900}'
```

```js
const order = await client.createOrder({ plan: 'creator', amount: 9900 });
console.log(order.order_id, order.pay_params);
```

```python
order = api("POST", "/orders", headers=auth_j, json={"plan": "creator", "amount": 9900})
print(order["order_id"], order["pay_params"])
```

201 响应：

```json
{
  "order_id": "o_1a2b3c4d",
  "status": "pending",
  "amount": 9900,
  "pay_params": { "channel": "wechat", "prepay_id": "wx_demo_20261219", "qr_code": "https://pay.ipr.red/qr/o_1a2b3c4d" }
}
```

---

## 13 批次详情（免登录）`GET /anchor/batches/{id}`

返回某批次的 Merkle 根、txid、区块高度、条目数。任何人可用它独立验算自己的 `merkle_proof`。

```bash
curl "$BASE/anchor/batches/b_20261219_1"
```

```js
const batch = await client.getAnchorBatch('b_20261219_1');
console.log(batch.merkle_root, batch.item_count, batch.txid);
```

```python
batch = requests.get(f"{BASE}/anchor/batches/{batch_id}", timeout=15).json()
print(batch["merkle_root"], batch["item_count"], batch["txid"])
```

200 响应：

```json
{
  "id": "b_20261219_1",
  "merkle_root": "4f9c2a1b3d5e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f709",
  "txid": "b0a1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f90123",
  "block_height": 871533,
  "status": "confirmed",
  "item_count": 100,
  "broadcast_at": "2026-12-19T18:25:00+08:00",
  "confirmed_at": "2026-12-19T18:31:02+08:00",
  "explorer_url": "https://mempool.space/tx/b0a1c2…0123"
}
```

---

## 14. 错误响应与 13 个业务错误码

统一结构：

```json
{
  "error": {
    "code": "HASH_MISMATCH",
    "message": "前后端指纹不一致，请重试",
    "details": { "client_hash": "8f3a…", "server_hash": "0000…" },
    "request_id": "req_55667788"
  }
}
```

| code | HTTP | 含义 | 前端处理 |
|---|---|---|---|
| INVALID_INPUT | 400 | 字段缺失/格式错误 | 定位到具体字段提示 |
| UNAUTHENTICATED | 401 | 未登录 / token 失效 | 跳登录 |
| FORBIDDEN | 403 | 无权操作 | 提示 |
| NOT_FOUND | 404 | 资源不存在 | 404 页 |
| REVIEW_REJECTED | 422 | 审核不通过 | 展示拒绝原因 + 修改入口 |
| HASH_MISMATCH | 422 | 前后端指纹不一致 | 提示重试，记录告警 |
| SLUG_TAKEN | 409 | 二级域名已被占用 | 自动建议加 `-2` |
| QUOTA_EXCEEDED | 402 | 额度用尽 | 引导付费 |
| PAYMENT_REQUIRED | 402 | 未支付 | 拉起支付 |
| FILE_TOO_LARGE | 413 | 文件超限 | 提示上限 |
| UNSUPPORTED_TYPE | 415 | 类型不支持 | 提示允许类型 |
| RATE_LIMITED | 429 | 操作过于频繁 | 按 `Retry-After` 倒计时 |
| CHAIN_UNAVAILABLE | 503 | 上链服务暂不可用 | 作品进队列，稍后自动重试 |

> 错误响应必带 `request_id`，排障时把它给后端即可定位日志。

---

## 15. 完整链路：上传 → 提交 → 轮询 → 证书 → 验证

```bash
# 1) 起本地 mock（默认 http://127.0.0.1:8787/v1）
node mock-server.js

# 2) 新开一个终端，跑端到端脚本（13 个接口一条龙，约 1 秒）
node examples/quickstart.mjs

# 3) 打真实环境
IPR_BASE_URL=https://api.ipr.red/v1 IPR_TOKEN=xxx node examples/quickstart.mjs
```

脚本每步打印 `[步骤名]` + 该步返回的字段（JSON 缩进），真实输出前两段形如：

```text
[01 上传凭证] {
  "file_id": "f_3d2c1b0a",
  "upload_method": "PUT",
  "expires_at": "2026-12-19T18:35:31+08:00"
}

[02 作品已受理] {
  "id": "w_7f3a91c2",
  "slug": "work-8f3a91",
  "addr": "work-8f3a91.ipr.red",
  "status": "reviewing",
  "hash": "8f3a9c21d4e5f60718293a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2bc21e",
  "created_at": "2026-12-19T18:20:31+08:00"
}
…
[05 已上链确认] { "batch_id": "b_20261219_1", "block_height": 871533, … }
[06 证书 JSON]  { "cert_no": "IPR-20261219-8F3A9C21", "hash": "8f3a9c21d4e5f607…", … }
…
全部 13 个接口调用完成 ✅
```

手动用 curl 走一遍主链路：

```bash
BASE=http://127.0.0.1:8787/v1; TOKEN=dev-token; AUTH="Authorization: Bearer $TOKEN"

# 02 提交作品
curl -s -X POST "$BASE/works" -H "$AUTH" -H "Content-Type: application/json" -d '{
  "title":"论共识确权：从「盖章」到「见证」","author":"林远","type":"text",
  "visibility":"public","content_text":"权利不是被授予的，而是被见证的。……","agree_terms":true }'

# 05 轮询状态（mock 默认直接 anchored；加 ?scenario=reviewing 看中间态）
curl -s "$BASE/works/w_7f3a91c2/status" -H "$AUTH"

# 06 证书 JSON / 07 离线证书
curl -s "$BASE/works/w_7f3a91c2/certificate" -H "$AUTH"
curl -sO "$BASE/works/w_7f3a91c2/certificate.html" -H "$AUTH"

# 09 公开页（免登录）
curl -s "$BASE/public/works/work-8f3a91"

# 10 独立验证（免登录）
curl -s -X POST "$BASE/verify" -H "Content-Type: application/json" \
  -d '{"content":"权利不是被授予的，而是被见证的。……"}'

# 13 批次详情（免登录）
curl -s "$BASE/anchor/batches/b_20261219_1"
```

---

## 附：mock 场景速查

场景用 `?scenario=<name>` 或请求头 `X-Mock-Scenario: <name>` 指定；不指定走 `default`。

| 接口 | 可用场景 → 状态码 / fixture |
|---|---|
| `POST /works` | `invalid` 400 · `slug-taken` 409 · `quota-exceeded` 402 · `hash-mismatch` 422 · `rate-limited` 429 · `chain-unavailable` 503 |
| `GET /works/:id` | `not-found` 404 |
| `GET /works/:id/status` | `reviewing` · `anchored` · `rejected` · `failed`（均 200） |
| `GET /works/:id/certificate` | `receipt` 200（回执版，txid=null） |
| `POST /works/:id/takedown` | `forbidden` 403 |
| `GET /public/works/:slug` | `takedown` 410 |
| `POST /verify` | `match` · `mismatch` · `not-found`（均 200，看 `hash_matches` / `found`） |

> 未知 scenario 返回 `400 INVALID_INPUT`，错误信息里列出该接口可选场景。

<!-- 文档与 openapi.yaml 双源同步：字段以 openapi.yaml 为准，示例值以 fixtures/ 为准 -->
