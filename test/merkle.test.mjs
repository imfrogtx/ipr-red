import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  buildMerkle,
  verifyProof,
  opReturnPayload,
  extractOpReturnRoot,
  TEST_VECTOR,
  selfTest,
} from "../tools/verify-proof.mjs";

const h = (s) => createHash("sha256").update(s).digest("hex");

test("协议文档测试向量：3 件作品 merkle_root 与证明", () => {
  const hashes = TEST_VECTOR.ids.map((id) => createHash("sha256").update(`ipr-red-protocol-v0.1/${id}`).digest("hex"));
  const m = buildMerkle(hashes);
  assert.equal(m.root, TEST_VECTOR.root);
  assert.equal(m.proofs.length, 3);
  m.proofs.forEach((p, i) => assert.equal(verifyProof(hashes[i], p, m.root), true));
  assert.equal(verifyProof(h("被篡改的内容"), m.proofs[0], m.root), false);
});

test("1..17 件批次（含奇数复制末尾）：每条证明独立验算通过，篡改均失败", () => {
  for (let n = 1; n <= 17; n++) {
    const hashes = Array.from({ length: n }, (_, i) => h(`batch-${n}-item-${i}`));
    const m = buildMerkle(hashes);
    assert.equal(m.leaves.length, n);
    assert.equal(verifyProof(hashes[n - 1], m.proofs[n - 1], m.root), true);
    for (let i = 0; i < n; i++) {
      assert.equal(verifyProof(hashes[i], m.proofs[i], m.root), true, `n=${n} i=${i}`);
      assert.equal(verifyProof(hashes[i], m.proofs[i], "ff".repeat(32)), false);
    }
    // 篡改任一证明项
    if (n > 1) {
      const bad = m.proofs[0].map((p, idx) => (idx === 0 ? { ...p, h: "00".repeat(32) } : p));
      assert.equal(verifyProof(hashes[0], bad, m.root), false);
    }
  }
});

test("单件批次：root = leaf_hash = SHA-256(0x00 || hash)", () => {
  const hh = h("single-work");
  const m = buildMerkle([hh]);
  const expectLeaf = createHash("sha256").update(Buffer.concat([Buffer.from([0]), Buffer.from(hh, "hex")])).digest("hex");
  assert.equal(m.root, expectLeaf);
  assert.equal(m.leaves[0], expectLeaf);
  assert.deepEqual(m.proofs[0], []);
  assert.equal(verifyProof(hh, m.proofs[0], m.root), true);
});

test("OP_RETURN 载荷 = 49505201 || merkle_root（36 字节）且可解析", () => {
  const m = buildMerkle([h("a"), h("b"), h("c")]);
  const payload = opReturnPayload(m.root);
  assert.equal(payload.length, 36);
  assert.equal(payload.toString("hex"), "49505201" + m.root);
  const tx = { vout: [{ value: 0, scriptpubkey: "6a24" + payload.toString("hex") }, { value: 1, scriptpubkey: "0014" + "11".repeat(20) }] };
  assert.equal(extractOpReturnRoot(tx), m.root);
  assert.equal(extractOpReturnRoot({ vout: [{ scriptpubkey: "6a10" + "00".repeat(16) }] }), null);
});

test("内置 --test 自检全部通过", () => {
  const r = selfTest();
  assert.equal(r.ok, true);
  assert.deepEqual(r.checks.filter((c) => !c.ok), []);
});
