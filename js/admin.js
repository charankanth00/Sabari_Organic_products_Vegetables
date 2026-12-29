(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));

  const state = {
    shop: clone(window.SHOP),
    cats: clone(window.CATEGORIES),
    products: clone(window.PRODUCTS),
    faq: clone(window.FAQ),
    pendingImages: {}, // imgName -> base64 JPEG (no data: prefix)
    editingIndex: -1
  };

  const GH_KEY = "skn-gh-admin";
  const loadGh = () => {
    try { return JSON.parse(localStorage.getItem(GH_KEY)) || { repo: "charankanth00/Sabari_Organic_products_Vegetables", branch: "main", prefix: "", token: "" }; }
    catch { return { repo: "charankanth00/Sabari_Organic_products_Vegetables", branch: "main", prefix: "", token: "" }; }
  };
  const saveGh = cfg => {
    try { localStorage.setItem(GH_KEY, JSON.stringify(cfg)); } catch { /* private mode */ }
  };

  function showStatus(msg, isErr = false) {
    const bar = $("#statusBar");
    bar.textContent = msg;
    bar.classList.toggle("is-err", isErr);
    bar.hidden = false;
  }

  /* ---------- Tabs ---------- */
  $$(".adm-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      $$(".adm-tab").forEach(t => t.setAttribute("aria-selected", String(t === tab)));
      $$(".adm-panel").forEach(p => { p.hidden = p.id !== `panel-${tab.dataset.tab}`; });
    });
  });

  /* ---------- Products Table ---------- */
  function catName(id) {
    return state.cats.find(c => c.id === id)?.name.en || id;
  }

  function renderCategorySelects() {
    const filterOpts = `<option value="all">All categories (${state.products.length})</option>` +
      state.cats.map(c => `<option value="${esc(c.id)}">${esc(c.name.en)}</option>`).join("");
    const curFilter = $("#admCatFilter").value || "all";
    $("#admCatFilter").innerHTML = filterOpts;
    $("#admCatFilter").value = curFilter;
    $("#dlgCat").innerHTML = state.cats.map(c => `<option value="${esc(c.id)}">${esc(c.name.en)}</option>`).join("");
  }

  function renderProducts() {
    $("#prodCount").textContent = state.products.length;
    const q = $("#admSearch").value.trim().toLowerCase();
    const cat = $("#admCatFilter").value || "all";
    const rows = state.products
      .map((p, idx) => ({ p, idx }))
      .filter(({ p }) => (cat === "all" || p.cat === cat) &&
        (!q || [p.id, p.name.en, p.name.te, p.keywords || ""].join(" ").toLowerCase().includes(q)));

    $("#prodRows").innerHTML = rows.map(({ p, idx }) => {
      const thumbSrc = state.pendingImages[p.img]
        ? `data:image/jpeg;base64,${state.pendingImages[p.img]}`
        : `images/products/${encodeURIComponent(p.img)}.jpg`;
      const pendingBadge = state.pendingImages[p.img] ? `<span class="pending-dot">New photo</span>` : "";
      return `<tr data-idx="${idx}">
        <td><img class="thumb" src="${thumbSrc}" alt="" loading="lazy"></td>
        <td><b>${esc(p.name.en)}</b>${pendingBadge}<span class="sub-te">${esc(p.name.te)} · <code>${esc(p.id)}</code></span></td>
        <td>${esc(catName(p.cat))}</td>
        <td><input class="price-in" type="number" min="1" step="1" value="${p.price}" data-price-idx="${idx}" aria-label="Price for ${esc(p.name.en)}"></td>
        <td>/${esc(p.unit)}</td>
        <td><div class="row-actions">
          <button type="button" class="btn outline sm" data-edit="${idx}">Edit</button>
          <button type="button" class="btn danger-outline sm" data-del="${idx}">Delete</button>
        </div></td>
      </tr>`;
    }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px">No matching products.</td></tr>`;
  }

  $("#admSearch").addEventListener("input", renderProducts);
  $("#admCatFilter").addEventListener("change", renderProducts);

  $("#prodRows").addEventListener("change", e => {
    const idx = e.target.dataset.priceIdx;
    if (idx === undefined) return;
    const val = Math.max(1, Math.round(Number(e.target.value) || 0));
    state.products[idx].price = val;
    e.target.value = val;
    showStatus(`Updated price for "${state.products[idx].name.en}" to ₹${val}/${state.products[idx].unit}. Remember to Publish Live to GitHub.`);
  });

  $("#prodRows").addEventListener("click", e => {
    const editBtn = e.target.closest("[data-edit]");
    if (editBtn) { openProductDialog(Number(editBtn.dataset.edit)); return; }
    const delBtn = e.target.closest("[data-del]");
    if (delBtn) {
      const idx = Number(delBtn.dataset.del);
      const name = state.products[idx].name.en;
      if (!confirm(`Remove "${name}" from the catalog?`)) return;
      state.products.splice(idx, 1);
      renderCategorySelects();
      renderProducts();
      showStatus(`Removed "${name}". Remember to Publish Live to GitHub.`);
    }
  });

  /* ---------- Product Add / Edit Dialog ---------- */
  const dlg = $("#prodDialog");
  const pf = $("#prodForm").elements;

  function openProductDialog(idx = -1) {
    state.editingIndex = idx;
    const isNew = idx === -1;
    $("#dlgTitle").textContent = isNew ? "Add New Product" : `Edit: ${state.products[idx].name.en}`;
    const p = isNew ? {
      id: "",
      cat: $("#admCatFilter").value !== "all" ? $("#admCatFilter").value : state.cats[0].id,
      price: 100,
      unit: "kg",
      sizes: [0.5, 1, 2, 5, 10, 25],
      name: { en: "", te: "" },
      about: { en: "", te: "" },
      use: { en: "", te: "" },
      store: {
        en: "Keep in an airtight container in a cool, dry place. Use a dry spoon.",
        te: "గాలి చొరబడని డబ్బాలో చల్లని, పొడి చోట ఉంచండి. పొడి చెంచా వాడండి."
      },
      tip: null,
      keywords: "",
      img: ""
    } : state.products[idx];

    pf.id.value = p.id;
    pf.cat.value = p.cat;
    pf.price.value = p.price;
    pf.unit.value = p.unit || "kg";
    pf.sizes.value = (p.sizes || [0.5, 1, 2, 5, 10, 25]).join(", ");
    pf.nameEn.value = p.name?.en || "";
    pf.nameTe.value = p.name?.te || "";
    pf.aboutEn.value = p.about?.en || "";
    pf.aboutTe.value = p.about?.te || "";
    pf.useEn.value = p.use?.en || "";
    pf.useTe.value = p.use?.te || "";
    pf.storeEn.value = p.store?.en || "";
    pf.storeTe.value = p.store?.te || "";
    pf.tipEn.value = p.tip?.en || "";
    pf.tipTe.value = p.tip?.te || "";
    pf.keywords.value = p.keywords || "";
    pf.img.value = p.img || "";
    $("#dlgPhotoFile").value = "";
    updateDialogPreview(p.img);
    dlg.showModal();
  }

  function updateDialogPreview(imgName) {
    const prev = $("#dlgPhotoPreview");
    if (imgName && state.pendingImages[imgName]) {
      prev.src = `data:image/jpeg;base64,${state.pendingImages[imgName]}`;
    } else if (imgName) {
      prev.src = `images/products/${encodeURIComponent(imgName)}.jpg`;
    } else {
      prev.removeAttribute("src");
    }
  }

  pf.id.addEventListener("input", () => {
    if (state.editingIndex === -1 && !pf.img.dataset.touched) {
      pf.img.value = pf.id.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
    }
  });
  pf.img.addEventListener("input", () => {
    pf.img.dataset.touched = "1";
    updateDialogPreview(pf.img.value.trim());
  });

  // Auto-resize uploaded image to 640x480 JPEG (matching existing product photos)
  $("#dlgPhotoFile").addEventListener("change", e => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!pf.img.value.trim() && pf.id.value.trim()) pf.img.value = pf.id.value.trim();
    const imgKey = pf.img.value.trim() || "product-photo";
    pf.img.value = imgKey;

    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => {
        const w = 640, h = 480;
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d");
        const scale = Math.max(w / im.width, h / im.height);
        const dw = im.width * scale, dh = im.height * scale;
        ctx.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
        state.pendingImages[imgKey] = dataUrl.split(",")[1];
        $("#dlgPhotoPreview").src = dataUrl;
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  $("#btnAddProduct").addEventListener("click", () => { delete pf.img.dataset.touched; openProductDialog(-1); });
  $("#btnCloseDlg").addEventListener("click", () => dlg.close());
  $("#btnCancelDlg").addEventListener("click", () => dlg.close());

  $("#prodForm").addEventListener("submit", e => {
    e.preventDefault();
    const id = pf.id.value.trim().toLowerCase();
    const duplicate = state.products.some((p, i) => p.id === id && i !== state.editingIndex);
    if (duplicate) { alert(`Product ID "${id}" already exists. Please use a unique ID.`); return; }

    const sizes = pf.sizes.value.split(",").map(s => Number(s.trim())).filter(n => Number.isFinite(n) && n > 0);
    if (!sizes.length) { alert("Please enter at least one valid pack size (e.g. 0.5, 1, 2, 5)."); return; }

    const obj = {
      id,
      cat: pf.cat.value,
      name: { en: pf.nameEn.value.trim(), te: pf.nameTe.value.trim() },
      price: Math.max(1, Math.round(Number(pf.price.value))),
      unit: pf.unit.value,
      sizes,
      about: { en: pf.aboutEn.value.trim(), te: pf.aboutTe.value.trim() },
      use: { en: pf.useEn.value.trim(), te: pf.useTe.value.trim() },
      store: { en: pf.storeEn.value.trim(), te: pf.storeTe.value.trim() },
      img: pf.img.value.trim() || id
    };
    if (pf.tipEn.value.trim() || pf.tipTe.value.trim()) {
      obj.tip = { en: pf.tipEn.value.trim(), te: pf.tipTe.value.trim() };
    }
    if (pf.keywords.value.trim()) obj.keywords = pf.keywords.value.trim();

    if (state.editingIndex === -1) state.products.push(obj);
    else state.products[state.editingIndex] = obj;

    dlg.close();
    renderCategorySelects();
    renderProducts();
    showStatus(`Saved "${obj.name.en}". Click "Publish Live to GitHub" when ready to go live.`);
  });

  /* ---------- Categories & FAQ ---------- */
  function renderCatsAndFaq() {
    $("#catRows").innerHTML = state.cats.map((c, i) => `
      <div class="item-card grid-2" data-cat-idx="${i}">
        <label>Category Name (English)<input value="${esc(c.name.en)}" data-cat-en="${i}"></label>
        <label>Category Name (Telugu)<input value="${esc(c.name.te)}" data-cat-te="${i}"></label>
      </div>`).join("");

    $("#faqRows").innerHTML = state.faq.map((q, i) => `
      <div class="item-card" data-faq-idx="${i}">
        <div class="item-card-head">
          <b>FAQ #${i + 1}</b>
          <button type="button" class="btn danger-outline sm" data-del-faq="${i}">Delete</button>
        </div>
        <div class="grid-2">
          <label>Question (English)<input value="${esc(q.q.en)}" data-faq-qe="${i}"></label>
          <label>Question (Telugu)<input value="${esc(q.q.te)}" data-faq-qt="${i}"></label>
          <label>Answer (English)<textarea rows="2" data-faq-ae="${i}">${esc(q.a.en)}</textarea></label>
          <label>Answer (Telugu)<textarea rows="2" data-faq-at="${i}">${esc(q.a.te)}</textarea></label>
        </div>
      </div>`).join("");
  }

  $("#catRows").addEventListener("input", e => {
    const d = e.target.dataset;
    if (d.catEn !== undefined) state.cats[d.catEn].name.en = e.target.value;
    if (d.catTe !== undefined) state.cats[d.catTe].name.te = e.target.value;
  });

  $("#faqRows").addEventListener("input", e => {
    const d = e.target.dataset;
    if (d.faqQe !== undefined) state.faq[d.faqQe].q.en = e.target.value;
    if (d.faqQt !== undefined) state.faq[d.faqQt].q.te = e.target.value;
    if (d.faqAe !== undefined) state.faq[d.faqAe].a.en = e.target.value;
    if (d.faqAt !== undefined) state.faq[d.faqAt].a.te = e.target.value;
  });

  $("#faqRows").addEventListener("click", e => {
    const btn = e.target.closest("[data-del-faq]");
    if (!btn) return;
    state.faq.splice(Number(btn.dataset.delFaq), 1);
    renderCatsAndFaq();
  });

  $("#btnAddFaq").addEventListener("click", () => {
    state.faq.push({ q: { en: "", te: "" }, a: { en: "", te: "" } });
    renderCatsAndFaq();
  });

  /* ---------- Shop & FSSAI Form ---------- */
  const sf = $("#shopForm").elements;
  function loadShopForm() {
    const s = state.shop;
    sf.name.value = s.name || "";
    sf.owner.value = s.owner || "";
    sf.whatsapp.value = s.whatsapp || "";
    sf.phoneDisplay.value = s.phoneDisplay || "";
    sf.email.value = s.email || "";
    sf.instagram.value = s.instagram || "";
    sf.addrEn.value = s.address?.en || "";
    sf.addrTe.value = s.address?.te || "";
    sf.mapsLink.value = s.mapsLink || "";
    sf.mapsQuery.value = s.mapsQuery || "";
    sf.regNo.value = s.fssai?.registrationNo || "";
    sf.refNo.value = s.fssai?.referenceNo || "";
    sf.appliedOn.value = s.fssai?.appliedOn || "";
    sf.regName.value = s.fssai?.registeredName || "";
    sf.verifyUrl.value = s.fssai?.verifyUrl || "";
  }

  function syncShopFromForm() {
    state.shop.name = sf.name.value.trim();
    state.shop.owner = sf.owner.value.trim();
    state.shop.whatsapp = sf.whatsapp.value.replace(/\D/g, "");
    state.shop.phoneDisplay = sf.phoneDisplay.value.trim();
    state.shop.email = sf.email.value.trim();
    state.shop.instagram = sf.instagram.value.trim().replace(/^@/, "");
    state.shop.address = { en: sf.addrEn.value.trim(), te: sf.addrTe.value.trim() };
    state.shop.mapsLink = sf.mapsLink.value.trim();
    state.shop.mapsQuery = sf.mapsQuery.value.trim();
    state.shop.fssai = {
      registrationNo: sf.regNo.value.trim(),
      referenceNo: sf.refNo.value.trim(),
      appliedOn: sf.appliedOn.value.trim(),
      registeredName: sf.regName.value.trim(),
      verifyUrl: sf.verifyUrl.value.trim()
    };
  }
  $("#shopForm").addEventListener("input", syncShopFromForm);

  /* ---------- File Serialization ---------- */
  function buildProductsJs() {
    return `/* PRODUCT LIST - Managed via admin.html */\n(function () {\n  window.CATEGORIES = ${JSON.stringify(state.cats, null, 2)};\n\n  window.PRODUCTS = ${JSON.stringify(state.products, null, 2)};\n\n  /* {phone} is filled from config.js */\n  window.FAQ = ${JSON.stringify(state.faq, null, 2)};\n})();\n`;
  }

  function buildConfigJs() {
    syncShopFromForm();
    return `/* SHOP SETTINGS - Managed via admin.html */\nwindow.SHOP = ${JSON.stringify(state.shop, null, 2)};\n`;
  }

  function downloadFile(filename, text) {
    const blob = new Blob([text], { type: "application/javascript;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  $("#btnDlProducts").addEventListener("click", () => downloadFile("products.js", buildProductsJs()));
  $("#btnDlConfig").addEventListener("click", () => downloadFile("config.js", buildConfigJs()));
  $("#btnDownloadAll").addEventListener("click", () => {
    downloadFile("products.js", buildProductsJs());
    setTimeout(() => downloadFile("config.js", buildConfigJs()), 250);
    showStatus("Downloaded products.js and config.js. Upload them to your js/ folder on GitHub.");
  });

  /* ---------- GitHub Publish ---------- */
  const gf = $("#ghForm").elements;
  function loadGhForm() {
    const cfg = loadGh();
    gf.repo.value = cfg.repo || "charankanth00/Sabari_Organic_products_Vegetables";
    gf.branch.value = cfg.branch || "main";
    gf.prefix.value = cfg.prefix ?? "";
    gf.token.value = cfg.token || "";
  }
  function currentGhFromForm() {
    let prefix = gf.prefix.value.trim().replace(/^\/+/, "");
    if (prefix && !prefix.endsWith("/")) prefix += "/";
    return {
      repo: gf.repo.value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, ""),
      branch: gf.branch.value.trim() || "main",
      prefix,
      token: gf.token.value.replace(/\s+/g, "")
    };
  }

  $("#ghForm").addEventListener("submit", e => {
    e.preventDefault();
    const cfg = currentGhFromForm();
    saveGh(cfg);
    showStatus("GitHub settings saved in this browser.");
  });

  $("#btnClearGh").addEventListener("click", () => {
    try { localStorage.removeItem(GH_KEY); } catch { /* ignore */ }
    gf.token.value = "";
    showStatus("Cleared saved GitHub token from this browser.");
  });

  async function ghApi(cfg, path, method = "GET", body = null) {
    const url = path
      ? `https://api.github.com/repos/${cfg.repo}/${path}`
      : `https://api.github.com/repos/${cfg.repo}`;
    const res = await fetch(url, {
      method,
      headers: {
        "Authorization": `Bearer ${cfg.token.replace(/\s+/g, "")}`,
        "Accept": "application/vnd.github+json",
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `GitHub HTTP ${res.status}`);
    return data;
  }

  $("#btnTestGh").addEventListener("click", async () => {
    const cfg = currentGhFromForm();
    if (!cfg.repo || !cfg.token) { showStatus("Enter repository (owner/repo) and token first.", true); return; }
    try {
      const repoInfo = await ghApi(cfg, "");
      saveGh(cfg);
      showStatus(`Connected to ${repoInfo.full_name} (default branch: ${repoInfo.default_branch}).`);
    } catch (err) {
      showStatus(`GitHub connection failed: ${err.message}`, true);
    }
  });

  const toBase64Utf8 = str => btoa(unescape(encodeURIComponent(str)));

  async function putRepoFile(cfg, relPath, base64Content, message) {
    const fullPath = `${cfg.prefix}${relPath}`;
    let sha;
    try {
      const existing = await ghApi(cfg, `contents/${fullPath}?ref=${encodeURIComponent(cfg.branch)}`);
      sha = existing.sha;
    } catch { /* new file */ }
    await ghApi(cfg, `contents/${fullPath}`, "PUT", {
      message,
      content: base64Content,
      branch: cfg.branch,
      ...(sha ? { sha } : {})
    });
  }

  $("#btnPublish").addEventListener("click", async () => {
    const cfg = loadGh();
    if (!cfg.repo || !cfg.token) {
      $$(".adm-tab").find(t => t.dataset.tab === "github").click();
      showStatus("Please enter your GitHub repository & token in GitHub Publish Setup first (or use Download JS Files).", true);
      return;
    }
    const btn = $("#btnPublish");
    btn.disabled = true;
    try {
      const imgEntries = Object.entries(state.pendingImages);
      for (const [imgKey, b64] of imgEntries) {
        showStatus(`Uploading photo: images/products/${imgKey}.jpg...`);
        await putRepoFile(cfg, `images/products/${imgKey}.jpg`, b64, `Admin: add/update product photo ${imgKey}.jpg`);
        delete state.pendingImages[imgKey];
      }
      showStatus("Publishing js/products.js...");
      await putRepoFile(cfg, "js/products.js", toBase64Utf8(buildProductsJs()), "Admin: update products and FAQ");
      showStatus("Publishing js/config.js...");
      await putRepoFile(cfg, "js/config.js", toBase64Utf8(buildConfigJs()), "Admin: update shop settings");
      renderProducts();
      showStatus("Published live to GitHub! GitHub Pages will update your live shop in ~30–60 seconds.");
    } catch (err) {
      showStatus(`Publish failed: ${err.message}`, true);
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- Init ---------- */
  renderCategorySelects();
  renderProducts();
  renderCatsAndFaq();
  loadShopForm();
  loadGhForm();
})();
