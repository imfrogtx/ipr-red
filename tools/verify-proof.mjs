#!/usr/bin/env node
/**
 * IPR.RED 发布即存证协议附录 v0.1 —— 独立验算工具（零依赖）
 *
 * 规则（见 docs/protocol-publish-to-prove-v0.1.html）：
 *   leaf  = SHA-256(0x00 || hash_bytes)
 *   node  = SHA-256(0x01 || left || right)，奇数层复制末尾
 *   proof = [{ h: 64 hex, pos: "L" | "R" }]，pos 表示兄弟在左还是右
 *   OP_RETURN 载荷 = 0x49 0x50 0x52 0x01 ("IPR\x01") || merkle_root(32B) = 36 字节
 *
 * 用法：
 *   node tools/verify-proof.mjs --test
 *   node tools/verify-proof.mjs --hash <64hex> --proof <json|proof.json> --root <64hex>
 *   node tools/verify-proof.mjs --cert <certificate.json>
 *   node tools/verify-proof.mjs --txid <txid> [--api https://mempool.space/api]
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const sha256 = (buf) => createHash("sha256").update(buf).digest();

export function leafHash(hashHex) {
  if (!/^[0-9a-f]{64}$/i.test(hashHex || "")) throw new Error("hash 需为 64 位十六进制");
  return sha256(Buffer.concat([Buffer.from([0x00]), Buffer.from(hashHex, "hex")]));
}

export function nodeHash(left, right) {
  return sha256(Buffer.concat([Buffer.from([0x01]), left, right]));
}

export function buildMerkle(hashes) {
  if (!Array.isArray(hashes) || !hashes.length) throw new Error("empty batch");
  const leaves = hashes.map((h) => leafHash(h));
  const layers = [leaves];
  let layer = leaves;
  while (layer.length > 1) {
    const next = [];
    for (let i = 0; i < layer.length; i += 2) next.push(nodeHash(layer[i], layer[i + 1] || layer[i]));
    layers.push(next);
    layer = next;
  }
  const proofs = leaves.map((_, idx) => {
    const proof = [];
    let i = idx;
    for (let lv = 0; lv < layers.length - 1; lv++) {
      const cur = layers[lv];
      if (i % 2 === 0) proof.push({ h: (cur[i + 1] || cur[i]).toString("hex"), pos: "R" });
      else proof.push({ h: cur[i - 1].toString("hex"), pos: "L" });
      i = Math.floor(i / 2);
    }
    return proof;
  });
  return { root: layer[0].toString("hex"), leaves: leaves.map((l) => l.toString("hex")), proofs };
}

export function verifyProof(hashHex, proof, rootHex) {
  let cur;
  try {
    cur = leafHash(hashHex);
  } catch {
    return false;
  }
  for (const p of proof || []) {
    if (!p || typeof p.h !== "string" || !/^[0-9a-f]{64}$/i.test(p.h)) return false;
    const sib = Buffer.from(p.h, "hex");
    if (p.pos === "L") cur = nodeHash(sib, cur);
    else if (p.pos === "R") cur = nodeHash(cur, sib);
    else return false;
  }
  return cur.toString("hex") === String(rootHex || "").toLowerCase();
}

export function opReturnPayload(rootHex) {
  if (!/^[0-9a-f]{64}$/i.test(rootHex || "")) throw new Error("root 需为 64 位十六进制");
  return Buffer.concat([Buffer.from([0x49, 0x50, 0x52, 0x01]), Buffer.from(rootHex, "hex")]);
}

/** 从 Esplora 风格的 tx.vout 中解析 `6a24 49505201 <root>`，返回 merkle root（hex）或 null */
export function extractOpReturnRoot(tx) {
  for (const v of tx?.vout || []) {
    const spk = String(v.scriptpubkey || "").toLowerCase();
    const i = spk.indexOf("49505201");
    if (i >= 4 && spk.startsWith("6a24", i - 4) && spk.length >= i + 8 + 64) return spk.slice(i + 8, i + 8 + 64);
  }
  return null;
}

/** 协议文档 03 节测试向量：3 件作品，hash = SHA-256("ipr-red-protocol-v0.1/" + id) */
export const TEST_VECTOR = {
  ids: ["w_0001", "w_0002", "w_0003"],
  root: "357c6528b013c0cac9c09f9f2fa0b5da5b0191baf5a0debb383206b9e9ef7cf0",
};

export function selfTest() {
  const hashes = TEST_VECTOR.ids.map((id) => createHash("sha256").update(`ipr-red-protocol-v0.1/${id}`).digest("hex"));
  const m = buildMerkle(hashes);
  const checks = [];
  const add = (name, cond) => checks.push({ name, ok: !!cond });
  add("测试向量 merkle_root 匹配协议文档", m.root === TEST_VECTOR.root);
  add("3 条证明均通过验算", m.proofs.every((p, i) => verifyProof(hashes[i], p, m.root)));
  add("篡改 hash 后验算失败", !verifyProof("00".repeat(32), m.proofs[0], m.root));
  add("篡改证明节点后验算失败", !verifyProof(hashes[0], [{ h: "11".repeat(32), pos: m.proofs[0][0].pos }], m.root));
  const single = buildMerkle([hashes[0]]);
  add("单件批次 root = leaf_hash", single.root === single.leaves[0] && verifyProof(hashes[0], single.proofs[0], single.root));
  const two = [hashes[0], hashes[1]];
  const pair = buildMerkle(two);
  add("偶数叶子批次证明可验", pair.proofs.every((p, i) => verifyProof(two[i], p, pair.root)));
  const payload = opReturnPayload(m.root);
  add("OP_RETURN 载荷为 36 字节且以 49505201 开头", payload.length === 36 && payload.toString("hex").startsWith("49505201"));
  add("可从交易输出解析回 merkle_root", extractOpReturnRoot({ vout: [{ scriptpubkey: "6a24" + payload.toString("hex") }] }) === m.root);
  return { ok: checks.every((c) => c.ok), root: m.root, checks, proofs: m.proofs };
}

function parseProof(arg) {
  if (!arg) throw new Error("缺少 --proof");
  let text = arg;
  if (fs.existsSync(arg)) text = fs.readFileSync(arg, "utf8");
  const val = JSON.parse(text);
  if (Array.isArray(val)) return val;
  if (Array.isArray(val.proof)) return val.proof;
  if (Array.isArray(val.merkle_proof)) return val.merkle_proof;
  if (Array.isArray(val.anchor?.merkle_proof)) return val.anchor.merkle_proof;
  throw new Error("证明需为数组，或包含 proof / merkle_proof / anchor.merkle_proof 字段");
}

async function fetchTx(api, txid) {
  const res = await fetch(`${api.replace(/\/$/, "")}/tx/${txid}`);
  if (!res.ok) throw new Error(`节点返回 ${res.status}：${(await res.text()).slice(0, 120)}`);
  return res.json();
}

async function main() {
  const argv = process.argv.slice(2);
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) opt[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
  }
  if (opt.test) {
    const r = selfTest();
    for (const c of r.checks) console.log(`${c.ok ? "✓" : "✗"} ${c.name}`);
    console.log(`\nmerkle_root ${r.root}\n结果：${r.ok ? "全部通过" : "存在失败"}`);
    process.exit(r.ok ? 0 : 1);
  }
  if (opt.cert) {
    const cert = JSON.parse(opt.cert === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(opt.cert, "utf8"));
    const proof = cert.anchor?.merkle_proof || [];
    const ok = cert.stage === "anchored" && verifyProof(cert.hash?.value, proof, cert.merkle_root);
    console.log(`证书编号：${cert.cert_no || "—"}\n阶段：${cert.stage || "—"}\nMerkle 根：${cert.merkle_root || "—"}\n验算：${ok ? "通过（内容指纹包含于该 Merkle 根）" : "未通过或证书尚未上链"}`);
    if (!ok && cert.stage !== "anchored") console.log("提示：受理回执（stage=receipt）尚未上链，无 Merkle 证明可验。");
    process.exit(ok ? 0 : 1);
  }
  if (opt.txid) {
    const api = typeof opt.api === "string" ? opt.api : "https://mempool.space/api";
    const tx = await fetchTx(api, opt.txid);
    const root = extractOpReturnRoot(tx);
    const raw = (tx.vout || []).map((v) => String(v.scriptpubkey || "").toLowerCase()).find((s) => s.startsWith("6a24"));
    console.log(`txid：${opt.txid}\nOP_RETURN 脚本：${raw ? raw.slice(0, 90) + "…" : "未找到"}\n解析结果：${root ? `merkle_root = ${root}` : "不是 IPR.RED v0.1 载荷（需 6a24 49505201 + 32 字节根）"}`);
    process.exit(root ? 0 : 1);
  }
  if (opt.hash && opt.root) {
    const proof = parseProof(opt.proof);
    const ok = verifyProof(String(opt.hash), proof, String(opt.root));
    console.log(`内容指纹：${opt.hash}\nMerkle 根：${opt.root}\n证明层数：${proof.length}\n验算：${ok ? "通过" : "未通过"}`);
    process.exit(ok ? 0 : 1);
  }
  console.log("用法：\n  node tools/verify-proof.mjs --test\n  node tools/verify-proof.mjs --hash <64hex> --proof <json|文件> --root <64hex>\n  node tools/verify-proof.mjs --cert <certificate.json>\n  node tools/verify-proof.mjs --txid <txid> [--api https://mempool.space/api]");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error("失败：", e.message);
    process.exit(1);
  });
}
