/**
 * Mock Server 与样例数据冒烟测试（零依赖，node:test）。
 * 运行：node --test test/  （Node.js 18+）
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { createMockServer } = require(path.join(ROOT, "mock-server.js"));

function startServer() {
  return new Promise((resolve) => {
    const server = createMockServer();
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

test("mock server: 健康检查与 13 条路由", async () => {
  const { server, base } = await startServer();
  try {
    const res = await fetch(`${base}/__health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.routes, 13);
    assert.equal(body.basePath, "/v1");
  } finally {
    server.close();
  }
});

test("mock server: 畸形百分号编码返回 400，进程不崩溃且后续请求正常", async () => {
  const { server, base } = await startServer();
  try {
    const bad = await fetch(`${base}/v1/works/%E0%A4%A`);
    assert.equal(bad.status, 400);
    const err = await bad.json();
    assert.equal(err.error.code, "INVALID_INPUT");
    assert.match(err.error.message, /编码/);

    // 服务仍存活
    const again = await fetch(`${base}/__health`);
    assert.equal(again.status, 200);
    const ok = await fetch(`${base}/v1/works/w_7f3a91c2`, {
      headers: { Authorization: "Bearer dev-token" },
    });
    assert.equal(ok.status, 200);
  } finally {
    server.close();
  }
});

test("mock server: 未知场景返回 400 并列出可选场景", async () => {
  const { server, base } = await startServer();
  try {
    const res = await fetch(`${base}/v1/works?scenario=not-a-scenario`);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error.code, "INVALID_INPUT");
    assert.match(body.error.message, /scenario/);
  } finally {
    server.close();
  }
});

test("mock server: 下架场景公开页返回 410", async () => {
  const { server, base } = await startServer();
  try {
    const res = await fetch(`${base}/v1/public/works/work-8f3a91?scenario=takedown`);
    assert.equal(res.status, 410);
  } finally {
    server.close();
  }
});

test("quickstart: 13 个接口端到端脚本退出码 0", async () => {
  const { server, base } = await startServer();
  try {
    const run = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [path.join(ROOT, "examples/quickstart.mjs")], {
        cwd: ROOT,
        env: { ...process.env, IPR_BASE_URL: `${base}/v1`, IPR_TOKEN: "dev-token", IPR_POLL_MS: "10", MOCK_LOG: "0" },
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      const timer = setTimeout(() => { child.kill(); reject(new Error("quickstart 超时")); }, 15000);
      child.on("close", (code) => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
    });
    assert.equal(run.code, 0, `stdout:\n${run.stdout}\nstderr:\n${run.stderr}`);
    assert.match(run.stdout, /全部 13 个接口调用完成/);
    assert.match(run.stdout, /09 公开页（下架前）/);
    assert.match(run.stdout, /08 已下架/);
  } finally {
    server.close();
  }
});

test("fixtures: routes.json 引用的 fixture 全部存在，18 业务 + 11 错误均合法 JSON", () => {
  const fixDir = path.join(ROOT, "fixtures");
  const manifest = JSON.parse(fs.readFileSync(path.join(fixDir, "routes.json"), "utf8"));
  const business = new Set();
  for (const route of manifest.routes) {
    const defs = [route.default, ...Object.values(route.scenarios || {})];
    for (const def of defs) {
      const p = path.join(fixDir, def.fixture);
      assert.ok(fs.existsSync(p), `缺少 fixture: ${def.fixture}`);
      if (def.fixture.endsWith(".json")) {
        JSON.parse(fs.readFileSync(p, "utf8"));
        if (!def.fixture.startsWith("errors/")) business.add(def.fixture);
      }
    }
  }
  const errorFiles = fs.readdirSync(path.join(fixDir, "errors")).filter((f) => f.endsWith(".json"));
  for (const f of errorFiles) JSON.parse(fs.readFileSync(path.join(fixDir, "errors", f), "utf8"));
  assert.equal(business.size, 18);
  assert.equal(errorFiles.length, 11);
});
