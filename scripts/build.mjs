// รวม src/ → index.html (GitHub Pages เสิร์ฟไฟล์นี้ตรง ๆ)
//   src/index.template.html : โครงหน้า HTML · บรรทัด <!-- @include css --> / <!-- @include js --> ถูกแทนด้วยไฟล์ใน src/css, src/js (เรียงตามเลขหน้าชื่อ)
// node scripts/build.mjs          → เขียน index.html
// node scripts/build.mjs --check  → ตรวจว่า index.html ตรงกับ src/ (ไม่เขียน)
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const parts = dir => readdirSync(join(root, "src", dir)).filter(f => /^\d{2}-.+\.(css|js)$/.test(f)).sort()
  .map(f => readFileSync(join(root, "src", dir, f), "utf8").replace(/\n$/, "")).join("\n");
const tpl = readFileSync(join(root, "src/index.template.html"), "utf8");
const marker = name => new RegExp(`^<!-- @include ${name} -->$`, "m");
for (const n of ["css", "js"]) if (!marker(n).test(tpl)) { console.error(`ไม่พบ <!-- @include ${n} --> ใน src/index.template.html`); process.exit(1); }
const html = tpl.replace(marker("css"), () => parts("css")).replace(marker("js"), () => parts("js"));
const out = join(root, "index.html");

if (process.argv.includes("--check")) {
  const cur = existsSync(out) ? readFileSync(out, "utf8") : "";
  if (cur !== html) { console.error("index.html ไม่ตรงกับ src/ — แก้ที่ src/ แล้วรัน npm run bundle"); process.exit(1); }
  console.log("index.html ตรงกับ src/");
} else {
  writeFileSync(out, html);
  console.log(`สร้าง index.html (${(html.length / 1024).toFixed(0)} KB)`);
}
