/* Shared asynchronous data loader for storefront (index.html) and admin (admin.html). */
(function () {
  "use strict";

  async function fetchJson(path, { revalidate = true } = {}) {
    let res;
    try {
      res = await fetch(path, {
        cache: revalidate ? "no-cache" : "default",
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
    if (!Array.isArray(categories)) {
      throw new Error("Invalid categories list in data/categories.json.");
    }
    if (!Array.isArray(products)) {
      throw new Error("Invalid products list in data/products.json.");
    }
    if (!Array.isArray(faq)) {
      throw new Error("Invalid FAQ list in data/faq.json.");
    }
  }

  async function loadAll(opts = {}) {
    const [shop, categories, products, faq] = await Promise.all([
      fetchJson("data/shop.json", opts),
      fetchJson("data/categories.json", opts),
      fetchJson("data/products.json", opts),
      fetchJson("data/faq.json", opts)
    ]);
    validateData(shop, categories, products, faq);
    return { shop, categories, products, faq };
  }

  window.SKNData = { loadAll, fetchJson, validateData };
})();
