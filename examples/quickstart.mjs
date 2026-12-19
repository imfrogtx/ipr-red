/**
 * 端到端调用示例：串起 13 个接口（默认打本地 mock server）
 *
 * 启动 mock：node mock-server.js
 * 运行示例：node examples/quickstart.mjs
 * 打真实环境：IPR_BASE_URL=https://api.ipr.red/v1 IPR_TOKEN=xxx node examples/quickstart.mjs
 */
import { IprClient, IprError } from './ipr-client.mjs';

const baseUrl = process.env.IPR_BASE_URL || 'http://127.0.0.1:8787/v1';
const token = process.env.IPR_TOKEN || 'dev-token';
const client = new IprClient({ baseUrl, token });

const log = (step, data) => console.log(`\n[${step}]`, typeof data === 'string' ? data : JSON.stringify(data, null, 2));

try {
  // 01 文件上传凭证（文件作品才需要；示例为文本作品仍调一次看返回结构）
  const ticket = await client.createUploadTicket({
    filename: 'design-draft.pdf',
    content_type: 'application/pdf',
    size_bytes: 1048576,
  });
  log('01 上传凭证', { file_id: ticket.file_id, upload_method: ticket.upload_method, expires_at: ticket.expires_at });

  // 02 提交作品 → reviewing
  const created = await client.createWork({
    title: '论共识确权：从「盖章」到「见证」',
    author: '林远',
    type: 'text',
    visibility: 'public',
    content_text: '权利不是被授予的，而是被见证的。……',
    file_id: null,
    agree_terms: true,
  });
  log('02 作品已受理', created);
  const workId = created.id;

  // 03 列表 / 04 详情
  const list = await client.listWorks({ page: 1, page_size: 20 });
  log('03 作品列表', { total: list.total, first: list.items[0] && list.items[0].id });

  const detail = await client.getWork(workId);
  log('04 作品详情', { id: detail.id, status: detail.status, page_url: detail.page_url });

  // 05 轮询状态（mock 默认直接返回 anchored；真实环境每 30 秒一次）
  const finalStatus = await client.waitForAnchored(workId, {
    intervalMs: Number(process.env.IPR_POLL_MS || 50),
    timeoutMs: 10_000,
    onUpdate: (s) => console.log('   ...状态:', s.status),
  });
  log('05 已上链确认', finalStatus.anchor);

  // 06 证书 JSON / 07 离线证书 HTML
  const cert = await client.getCertificate(workId);
  log('06 证书 JSON', { cert_no: cert.cert_no, hash: cert.hash.value.slice(0, 16) + '…', verify_url: cert.verify_url });

  const html = await client.getCertificateHtml(workId);
  log('07 离线证书', { filename: html.filename, contentType: html.contentType, bytes: Buffer.byteLength(html.html) });

  // 09 公开页（免登录；真实环境必须在下架前访问，下架后返回 410）
  const pub = await client.getPublicWork(created.slug);
  log('09 公开页（下架前）', { title: pub.title, anchored: pub.anchored, block_height: pub.anchor && pub.anchor.block_height });

  // 08 下架（真实环境会撤下公开页，请谨慎调用）
  const taken = await client.takedownWork(workId, '演示：本人决定不再公开展示');
  log('08 已下架', taken);

  // 08→09 下架后再访问公开页：规格要求返回 410；无状态 mock 仍返回 200
  try {
    const stillThere = await client.getPublicWork(created.slug);
    log('09 下架后再访问（无状态 mock 仍为 200，真实环境应为 410）', { title: stillThere.title });
  } catch (err) {
    if (err instanceof IprError && (err.status === 410 || err.code === 'NOT_FOUND')) {
      log('09 下架后再访问', `已返回 ${err.status}（符合规格：公开页 410）`);
    } else {
      throw err;
    }
  }

  // 10 独立验证（传原文 / 指纹 / 证书号三选一）
  const verified = await client.verify({ content: '权利不是被授予的，而是被见证的。……' });
  log('10 验证结果', verified);

  // 11 举报
  const report = await client.createReport({ work_id: workId, reason: 'copyright', detail: '演示举报' });
  log('11 举报已受理', report);

  // 12 下单（金额单位：分）
  const order = await client.createOrder({ plan: 'creator', amount: 9900 });
  log('12 订单已创建', { order_id: order.order_id, status: order.status, amount: order.amount });

  // 13 批次详情（公开可查）
  const batch = await client.getAnchorBatch('b_20261219_1');
  log('13 批次详情', { id: batch.id, item_count: batch.item_count, block_height: batch.block_height });

  console.log('\n全部 13 个接口调用完成 ✅');
} catch (err) {
  if (err instanceof IprError) {
    console.error(`\n接口错误 [${err.status}] ${err.code}: ${err.message} (request_id=${err.requestId})`);
  } else {
    console.error('\n运行失败：', err);
  }
  process.exit(1);
}
