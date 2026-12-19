#!/usr/bin/env node
/**
 * 文档相对链接检查（零依赖）。
 * 检查 README.md / CONTRIBUTING.md / docs/*.html 中指向仓库内文件的相对链接是否存在。
 * 用法：node tools/check-links.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir, exts, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, exts, out);
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
  return out;
}

const files = [
  path.join(ROOT, "README.md"),
  path.join(ROOT, "CONTRIBUTING.md"),
  ...walk(path.join(ROOT, "docs"), [".html"]),
];

const broken = [];
let checked = 0;
const linkRe = /\]\(([^)]+)\)|href="([^"]+)"/g;

for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  let m;
  while ((m = linkRe.exec(text))) {
    let target = (m[1] || m[2] || "").trim();
    if (!target) continue;
    if (/^(https?:|mailto:|#|data:|javascript:)/i.test(target)) continue;
    target = target.split("#")[0].split("?")[0];
    if (!target || !/\.(md|html|json|yaml|yml|png|jpg|jpeg|svg)$/i.test(target)) continue;
    const resolved = path.resolve(path.dirname(file), decodeURIComponent(target));
    checked++;
    if (!fs.existsSync(resolved)) {
      broken.push(`${path.relative(ROOT, file)} -> ${target}`);
    }
  }
}

console.log(`已检查 ${files.length} 个文档，${checked} 条本地链接`);
if (broken.length) {
  console.error(`发现 ${broken.length} 条坏链：\n  ` + broken.join("\n  "));
  process.exit(1);
}
console.log("全部本地链接有效 ✅");
