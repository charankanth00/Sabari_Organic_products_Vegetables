/* Shared asynchronous data loader for storefront (index.html) and admin (admin.html). */
(function () {
  "use strict";

  async function fetchJson(path, { revalidate = true, bustCache = false, cacheToken = "" } = {}) {
    const url = bustCache && cacheToken ? `${path}?v=${encodeURIComponent(cacheToken)}` : path;
    let res;
    try {
      res = await fetch(url, {
        cache: bustCache ? "no-store" : (revalidate ? "no-cache" : "default"),
        headers: { "Accept": "application/json" }
      });
    } catch {
      throw new Error(`Network error while loading ${path}. Check your internet connection.`);
    }
    if (!res.ok) {
      throw new Error(`Failed to load ${path} (HTTP ${res.status}).`);
    }
    try {
      return await res.json();
    } catch {
      throw new Error(`Invalid JSON in ${path}.`);
    }
  }

  function validateData(shop, categories, products, faq) {
    if (!shop || typeof shop !== "object" || Array.isArray(shop) || !shop.name || !shop.whatsapp) {
      throw new Error("Invalid shop configuration in data/shop.json.");
    }
    if (!Array.isArray(categories) || categories.some(c => !c || !c.id || !c.name)) {
      throw new Error("Invalid categories list in data/categories.json.");
    }
    const catIds = new Set(categories.map(c => c.id));
    if (!Array.isArray(products) || products.some(p => !p || !p.id || !p.name || !Array.isArray(p.sizes) || !catIds.has(p.cat))) {
      throw new Error("Invalid or inconsistent product data in data/products.json.");
    }
    if (!Array.isArray(faq) || faq.some(f => !f || !f.q || !f.a)) {
      throw new Error("Invalid FAQ list in data/faq.json.");
    }
  }

  async function loadAll(opts = {}) {
    const cacheToken = opts.bustCache ? String(Date.now()) : "";
    const reqOpts = { ...opts, cacheToken };
    const [shop, categories, products, faq] = await Promise.all([
      fetchJson("data/shop.json", reqOpts),
      fetchJson("data/categories.json", reqOpts),
      fetchJson("data/products.json", reqOpts),
      fetchJson("data/faq.json", reqOpts)
    ]);
    validateData(shop, categories, products, faq);
    return { shop, categories, products, faq };
  }

  window.SKNData = { loadAll, fetchJson, validateData };
})();
