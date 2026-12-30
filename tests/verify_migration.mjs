import { execSync } from "node:child_process";
import fs from "node:fs";
import vm from "node:vm";

const origCfg = execSync("git show be9d7a0:js/config.js", { encoding: "utf8" });
const origProd = execSync("git show be9d7a0:js/products.js", { encoding: "utf8" });

const ctx = { window: {} };
vm.runInNewContext(origCfg, ctx);
vm.runInNewContext(origProd, ctx);

const shop = JSON.parse(fs.readFileSync("data/shop.json", "utf8"));
const cats = JSON.parse(fs.readFileSync("data/categories.json", "utf8"));
const prods = JSON.parse(fs.readFileSync("data/products.json", "utf8"));
const faq = JSON.parse(fs.readFileSync("data/faq.json", "utf8"));

const checks = [
  ["shop.json matches original config.js", JSON.stringify(ctx.window.SHOP) === JSON.stringify(shop)],
  ["categories.json matches original CATEGORIES (6)", cats.length === 6 && JSON.stringify(ctx.window.CATEGORIES) === JSON.stringify(cats)],
  ["products.json matches original PRODUCTS (49)", prods.length === 49 && JSON.stringify(ctx.window.PRODUCTS) === JSON.stringify(prods)],
  ["faq.json matches original FAQ (5)", faq.length === 5 && JSON.stringify(ctx.window.FAQ) === JSON.stringify(faq)]
];

let minRaw = Infinity;
let minItem = null;
for (const p of prods) {
  for (const s of p.sizes) {
    const raw = p.price * s;
    if (raw < minRaw) {
      minRaw = raw;
      minItem = { id: p.id, price: p.price, size: s, raw };
    }
  }
}

for (const [name, ok] of checks) {
  console.log(`[${ok ? "PASS" : "FAIL"}] ${name}`);
  if (!ok) process.exitCode = 1;
}
console.log("Smallest pack raw price:", JSON.stringify(minItem));
