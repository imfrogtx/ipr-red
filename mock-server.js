#!/usr/bin/env node
/**
 * IPR.RED 发布即存证 · 本地 Mock Server（零依赖）
 *
 * 用法：
 *   node mock-server.js                 # 默认 http://127.0.0.1:8787
 *   PORT=9000 node mock-server.js
 *   MOCK_DELAY_MS=300 node mock-server.js
 *
 * 场景切换：
 *   GET  /v1/works/w_7f3a91c2/status?scenario=reviewing
 *   或请求头  X-Mock-Scenario: reviewing
 *
 * 健壮性（v1.0.1）：
 *   - 路径参数 decodeURIComponent 失败 → 400 INVALID_INPUT（不再崩溃）
 *   - 请求处理异常统一兜底为 500 JSON（进程不退出）
 *   - fixture 路径用 path.relative 限制在 fixtures/ 目录内
 *
 * 另提供：
 *   GET /            → 服务信息与接口清单
 *   GET /__health    → 健康检查
 *   OPTIONS *        → CORS 预检
 */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

const FIX_DIR = path.resolve(__dirname, "fixtures");
const ROUTES_FILE = path.join(FIX_DIR, "routes.json");
const manifest = JSON.parse(fs.readFileSync(ROUTES_FILE, "utf8"));
const BASE_PATH = manifest.basePath || "/v1";

const compiled = manifest.routes.map((route) => {
  const keys = [];
  const pattern = route.path.replace(/:[^/]+/g, (m) => {
    keys.push(m.slice(1));
    return "([^/]+)";
  });
  return { route, keys, re: new RegExp("^" + pattern + "$") };
});

function matchRoute(method, pathname) {
  for (const item of compiled) {
    if (item.route.method !== method) continue;
    const m = item.re.exec(pathname);
    if (m) {
      const params = {};
      for (let i = 0; i < item.keys.length; i++) {
        let value;
        try {
          value = decodeURIComponent(m[i + 1]);
        } catch {
          return { badParam: item.keys[i] };
        }
        params[item.keys[i]] = value;
      }
      return { route: item.route, params };
    }
  }
  return null;
}

function sendJson(res, status, payload, extraHeaders) {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload, null, 2) + "\n";
  res.writeHead(status, Object.assign({
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  }, extraHeaders || {}));
  res.end(body);
}

function errorPayload(code, message, requestId) {
  return { error: { code, message, request_id: requestId } };
}

function pickScenario(route, scenarioName) {
  if (!scenarioName) return { def: route.default, name: "default" };
  if (route.scenarios && route.scenarios[scenarioName]) {
    return { def: route.scenarios[scenarioName], name: scenarioName };
  }
  return null;
}

function resolveFixture(rel) {
  const filePath = path.resolve(FIX_DIR, rel);
  const relative = path.relative(FIX_DIR, filePath);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) return null;
  return filePath;
}

function serveFixture(res, def, extraHeaders) {
  const filePath = resolveFixture(def.fixture);
  if (!filePath || !fs.existsSync(filePath)) {
    return sendJson(res, 500, errorPayload("INVALID_INPUT", "fixture 缺失: " + def.fixture, "req_mock_500"));
  }
  const text = fs.readFileSync(filePath, "utf8");
  const isJson = def.fixture.endsWith(".json");
  const body = isJson ? JSON.stringify(JSON.parse(text), null, 2) + "\n" : text;
  const headers = Object.assign({
    "Content-Type": def.contentType || "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "X-Mock-Fixture": def.fixture,
  }, extraHeaders || {}, def.headers || {});
  res.writeHead(def.status, headers);
  res.end(body);
}

function handleRequest(req, res, cors) {
  const parsed = new URL(req.url, "http://localhost");
  const pathname = parsed.pathname.replace(/\/+$/, "") || "/";

  if (req.method === "OPTIONS") {
    res.writeHead(204, cors);
    return res.end();
  }

  if (pathname === "/__health") {
    return sendJson(res, 200, { ok: true, routes: compiled.length, basePath: BASE_PATH }, cors);
  }

  if (pathname === "/") {
    return sendJson(res, 200, {
      name: "IPR.RED 发布即存证 Mock Server",
      basePath: BASE_PATH,
      health: "/__health",
      scenarioVia: ["?scenario=<name>", "X-Mock-Scenario: <name>"],
      endpoints: manifest.routes.map((r) => ({
        method: r.method,
        path: BASE_PATH + r.path,
        summary: r.summary,
        scenarios: Object.keys(r.scenarios || {}),
      })),
    }, cors);
  }

  // 只接受 /v1 前缀（与 openapi.yaml servers 一致）
  let relPath = null;
  if (pathname === BASE_PATH) relPath = "/";
  else if (pathname.startsWith(BASE_PATH + "/")) relPath = pathname.slice(BASE_PATH.length);
  if (relPath === null) {
    return sendJson(res, 404, errorPayload("NOT_FOUND", "未知路径，请使用 " + BASE_PATH + " 前缀", "req_mock_404"), cors);
  }

  const hit = matchRoute(req.method, relPath);
  if (hit && hit.badParam) {
    return sendJson(res, 400, errorPayload(
      "INVALID_INPUT",
      "路径参数编码不合法: " + hit.badParam + "（请使用合法的 URL 百分号编码）",
      "req_mock_400"
    ), cors);
  }
  if (!hit) {
    const notFound = JSON.parse(fs.readFileSync(path.join(FIX_DIR, "errors/not-found.json"), "utf8"));
    return sendJson(res, 404, notFound, cors);
  }

  const scenarioName = parsed.searchParams.get("scenario") || req.headers["x-mock-scenario"] || null;
  const picked = pickScenario(hit.route, scenarioName);
  if (!picked) {
    return sendJson(res, 400, errorPayload(
      "INVALID_INPUT",
      "未知 scenario: " + scenarioName + "，可选: " + Object.keys(hit.route.scenarios || {}).join(" / "),
      "req_mock_400"
    ), cors);
  }

  // 丢走请求体（mock 不依赖 body）
  req.resume();
  req.on("end", () => {
    const delay = Number(process.env.MOCK_DELAY_MS || 0);
    const finish = () => {
      try {
        serveFixture(res, picked.def, Object.assign({}, cors, { "X-Mock-Scenario": picked.name }));
        if (process.env.MOCK_LOG !== "0") {
          console.log(`${req.method} ${pathname}${scenarioName ? " [" + scenarioName + "]" : ""} -> ${picked.def.status} (${picked.def.fixture})`);
        }
      } catch (err) {
        sendJson(res, 500, errorPayload("INVALID_INPUT", "mock 内部错误: " + err.message, "req_mock_500"), cors);
      }
    };
    if (delay > 0) setTimeout(finish, delay);
    else finish();
  });
}

function createMockServer() {
  return http.createServer((req, res) => {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Mock-Scenario",
      "Access-Control-Expose-Headers": "Content-Disposition,X-Mock-Fixture,Retry-After",
    };
    try {
      handleRequest(req, res, cors);
    } catch (err) {
      sendJson(res, 500, errorPayload("INVALID_INPUT", "mock 内部错误: " + err.message, "req_mock_500"), cors);
    }
  });
}

module.exports = { createMockServer };

if (require.main === module) {
  const port = Number(process.env.PORT || 8787);
  createMockServer().listen(port, "127.0.0.1", () => {
    console.log(`IPR.RED mock server 已启动: http://127.0.0.1:${port}${BASE_PATH}`);
    console.log(`接口清单: http://127.0.0.1:${port}/   健康检查: http://127.0.0.1:${port}/__health`);
  });
}
