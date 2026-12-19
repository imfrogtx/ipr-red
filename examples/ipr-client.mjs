/**
 * IPR.RED 发布即存证 · 轻量 JS 客户端（零依赖，Node 18+ / 浏览器可用）
 *
 * 用法：
 *   import { IprClient, IprError } from './ipr-client.mjs';
 *   const client = new IprClient({ baseUrl: 'https://api.ipr.red/v1', token: process.env.IPR_TOKEN });
 *   const work = await client.createWork({ ... });
 *   const status = await client.waitForAnchored(work.id);
 *
 * 13 个方法一一对应 openapi.yaml 的 13 个接口。
 */
export class IprError extends Error {
  constructor(status, payload = {}, fallbackMessage) {
    const err = payload && payload.error ? payload.error : {};
    super(err.message || fallbackMessage || `HTTP ${status}`);
    this.name = 'IprError';
    this.status = status;
    this.code = err.code || 'UNKNOWN';
    this.details = err.details || null;
    this.requestId = err.request_id || null;
    this.raw = payload;
  }
}

export class IprClient {
  /**
   * @param {object} opts
   * @param {string} [opts.baseUrl] 默认 http://127.0.0.1:8787/v1（本地 mock）
   * @param {string} [opts.token]   Bearer token；公开接口不需要
   * @param {Function} [opts.fetchImpl]
   * @param {string} [opts.mockScenario] 仅本地 mock 调试用，会附加 X-Mock-Scenario 请求头
   */
  constructor({ baseUrl = 'http://127.0.0.1:8787/v1', token, fetchImpl, mockScenario } = {}) {
    this.baseUrl = String(baseUrl).replace(/\/+$/, '');
    this.token = token;
    this.fetchImpl = fetchImpl || ((...args) => fetch(...args));
    this.mockScenario = mockScenario;
  }

  async _request(method, path, { body, query, auth = true, headers = {} } = {}) {
    const url = new URL(this.baseUrl + path);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
      }
    }

    const h = { Accept: 'application/json', ...headers };
    if (body !== undefined) h['Content-Type'] = 'application/json';
    if (auth && this.token) h.Authorization = `Bearer ${this.token}`;
    if (this.mockScenario) h['X-Mock-Scenario'] = this.mockScenario;

    const res = await this.fetchImpl(url.toString(), {
      method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok) {
      let payload = {};
      try { payload = await res.json(); } catch { /* ignore */ }
      throw new IprError(res.status, payload, `请求失败：HTTP ${res.status}`);
    }

    if (contentType.includes('application/json')) return res.json();
    return res.text();
  }

  // 01 POST /uploads —— 申请文件直传凭证
  createUploadTicket(data) {
    return this._request('POST', '/uploads', { body: data });
  }

  // 02 POST /works —— 提交作品并进入审核
  createWork(data) {
    return this._request('POST', '/works', { body: data });
  }

  // 03 GET /works —— 我的作品列表
  listWorks({ status, page, page_size } = {}) {
    return this._request('GET', '/works', { query: { status, page, page_size } });
  }

  // 04 GET /works/{id} —— 作品详情
  getWork(id) {
    return this._request('GET', `/works/${encodeURIComponent(id)}`);
  }

  // 05 GET /works/{id}/status —— 轮询用轻量状态
  getWorkStatus(id) {
    return this._request('GET', `/works/${encodeURIComponent(id)}/status`);
  }

  // 06 GET /works/{id}/certificate —— 证书 JSON（机器可读版）
  getCertificate(id) {
    return this._request('GET', `/works/${encodeURIComponent(id)}/certificate`);
  }

  // 07 GET /works/{id}/certificate.html —— 离线证书 HTML
  async getCertificateHtml(id) {
    const res = await this.fetchImpl(`${this.baseUrl}/works/${encodeURIComponent(id)}/certificate.html`, {
      method: 'GET',
      headers: {
        Accept: 'text/html',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        ...(this.mockScenario ? { 'X-Mock-Scenario': this.mockScenario } : {}),
      },
    });
    if (!res.ok) {
      let payload = {};
      try { payload = await res.json(); } catch { /* ignore */ }
      throw new IprError(res.status, payload, `下载证书失败：HTTP ${res.status}`);
    }
    const html = await res.text();
    const disposition = res.headers.get('content-disposition') || '';
    const utf8Name = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
    const plainName = /filename="([^"]+)"/i.exec(disposition);
    let filename = 'IPR.RED-存证证书.html';
    if (utf8Name) {
      try { filename = decodeURIComponent(utf8Name[1]); } catch { /* ignore */ }
    } else if (plainName) {
      filename = plainName[1];
    }
    return { filename, contentType: res.headers.get('content-type') || 'text/html', html };
  }

  // 08 POST /works/{id}/takedown —— 作者申请下架
  takedownWork(id, reason) {
    const body = typeof reason === 'string' ? { reason } : reason;
    return this._request('POST', `/works/${encodeURIComponent(id)}/takedown`, { body });
  }

  // 09 GET /public/works/{slug} —— 公开页数据（免登录）
  getPublicWork(slug) {
    return this._request('GET', `/public/works/${encodeURIComponent(slug)}`, { auth: false });
  }

  // 10 POST /verify —— 独立验证（content / hash / cert_no 三选一）
  verify(input) {
    const body = typeof input === 'string' ? { content: input } : input;
    return this._request('POST', '/verify', { body, auth: false });
  }

  // 11 POST /reports —— 举报内容
  createReport(data) {
    return this._request('POST', '/reports', { body: data });
  }

  // 12 POST /orders —— 创建订单
  createOrder(data) {
    return this._request('POST', '/orders', { body: data });
  }

  // 13 GET /anchor/batches/{id} —— 批次详情（公开可查）
  getAnchorBatch(id) {
    return this._request('GET', `/anchor/batches/${encodeURIComponent(id)}`, { auth: false });
  }

  /**
   * 轮询直到 anchored（或 rejected / 超时）。
   * 建议 intervalMs=30000（PRD 要求 30 秒一次），timeoutMs 默认 15 分钟。
   */
  async waitForAnchored(id, { intervalMs = 30000, timeoutMs = 15 * 60 * 1000, onUpdate } = {}) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const st = await this.getWorkStatus(id);
      if (onUpdate) onUpdate(st);
      if (st.status === 'anchored') return st;
      if (st.status === 'rejected') {
        throw new IprError(422, {
          error: {
            code: 'REVIEW_REJECTED',
            message: (st.error && st.error.message) || (st.review && st.review.reason) || '审核未通过',
            request_id: null,
          },
        });
      }
      if (st.status === 'takedown') {
        throw new IprError(410, { error: { code: 'NOT_FOUND', message: '作品已下架', request_id: null } });
      }
      if (Date.now() + intervalMs > deadline) {
        throw new IprError(503, { error: { code: 'TIMEOUT', message: '等待上链确认超时，请稍后查询', request_id: null } });
      }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }
}
