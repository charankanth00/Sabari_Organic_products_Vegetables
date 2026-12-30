(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const toJson = o => JSON.stringify(o, null, 2) + "\n";

  const GH_KEY = "skn-gh-admin";
  const GH_TOKEN_KEY = "skn-gh-token";
  const DRAFT_KEY = "skn-admin-draft-v1";
  const MAX_IMG_BYTES = 15 * 1024 * 1024;
  const ALLOWED_IMG_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

  let published = { shop: {}, cats: [], products: [], faq: [] };
  let state = { shop: {}, cats: [], products: [], faq: [], pendingImages: {} };
  let editingIndex = -1;
  let baseCommitSha = "";
  let publishedCommitSha = "";
  let isPublishing = false;
  let isSavingProduct = false;
  let initialized = false;
  let draftTimer = null;

  const loadGh = () => {
    let base = { repo: "charankanth00/Sabari_Organic_products_Vegetables", branch: "main", prefix: "" };
    try {
      const raw = JSON.parse(localStorage.getItem(GH_KEY));
      if (raw && typeof raw === "object") {
        base = {
          repo: raw.repo || base.repo,
          branch: raw.branch || base.branch,
          prefix: raw.prefix ?? ""
        };
        if ("token" in raw) {
          localStorage.setItem(GH_KEY, JSON.stringify(base));
        }
      }
    } catch { /* ignore */ }
    let token = "";
    try { token = sessionStorage.getItem(GH_TOKEN_KEY) || ""; } catch { /* ignore */ }
    return { ...base, token };
  };
  const saveGh = cfg => {
    try {
      localStorage.setItem(GH_KEY, JSON.stringify({
        repo: cfg.repo,
        branch: cfg.branch,
        prefix: cfg.prefix
      }));
    } catch { /* private mode */ }
    try {
      if (cfg.token) sessionStorage.setItem(GH_TOKEN_KEY, cfg.token);
      else sessionStorage.removeItem(GH_TOKEN_KEY);
    } catch { /* private mode */ }
  };

  function showStatus(msg, level = "ok") {
    const bar = $("#statusBar");
    bar.textContent = msg;
    bar.classList.toggle("is-err", level === "err" || level === true);
    bar.classList.toggle("is-warn", level === "warn");
    bar.hidden = false;
  }

  /* ---------- Dirty State & Draft Persistence ---------- */
  function getChangedFiles() {
    const files = [];
    if (toJson(state.products) !== toJson(published.products)) files.push({ path: "data/products.json", content: toJson(state.products) });
    if (toJson(state.cats) !== toJson(published.cats)) files.push({ path: "data/categories.json", content: toJson(state.cats) });
    if (toJson(state.faq) !== toJson(published.faq)) files.push({ path: "data/faq.json", content: toJson(state.faq) });
    if (toJson(state.shop) !== toJson(published.shop)) files.push({ path: "data/shop.json", content: toJson(state.shop) });
    const images = Object.entries(state.pendingImages).map(([key, b64]) => ({
      key,
      path: `images/products/${key}.jpg`,
      base64: b64
    }));
    return { files, images };
  }

  function hasUnsavedChanges() {
    const { files, images } = getChangedFiles();
    return files.length > 0 || images.length > 0;
  }

  function updateDirtyUI() {
    const dirty = hasUnsavedChanges();
    $("#dirtyBadge").hidden = !dirty;
    $("#btnDiscard").hidden = !dirty;
  }

  function saveDraftNow() {
    updateDirtyUI();
    if (!hasUnsavedChanges()) {
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      return;
    }
    const payload = {
      shop: state.shop,
      cats: state.cats,
      products: state.products,
      faq: state.faq,
      pendingImages: state.pendingImages,
      baseCommitSha,
      savedAt: Date.now()
    };
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
    } catch {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...payload, pendingImages: {} }));
        showStatus("Draft text changes saved, but pending photos exceeded browser storage quota. Publish or export soon.", "warn");
      } catch {
        showStatus("Could not autosave draft to browser storage (quota/private mode). Export your files to avoid losing changes.", "warn");
      }
    }
  }

  function scheduleDraftSave() {
    updateDirtyUI();
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraftNow, 250);
  }

  window.addEventListener("beforeunload", e => {
    if (hasUnsavedChanges()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  $("#btnDiscard").addEventListener("click", () => {
    if (!hasUnsavedChanges()) return;
    if (!confirm("Discard all unsaved changes and restore the last published data?")) return;
    state = {
      shop: clone(published.shop),
      cats: clone(published.cats),
      products: clone(published.products),
      faq: clone(published.faq),
      pendingImages: {}
    };
    baseCommitSha = publishedCommitSha;
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    renderCategorySelects();
    renderProducts();
    renderCatsAndFaq();
    loadShopForm();
    updateDirtyUI();
    showStatus("Restored published data. All local draft changes discarded.");
  });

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
    $("#admCatFilter").value = [...$("#admCatFilter").options].some(o => o.value === curFilter) ? curFilter : "all";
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
        : `images/products/${encodeURIComponent(p.img)}.jpg${p.imgV ? `?v=${encodeURIComponent(p.imgV)}` : ""}`;
      const pendingBadge = state.pendingImages[p.img] ? `<span class="pending-dot">New photo</span>` : "";
      return `<tr data-idx="${idx}">
        <td><img class="thumb" src="${thumbSrc}" alt="" loading="lazy" onerror="this.style.opacity='0.3'"></td>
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
    const raw = Number(e.target.value);
    if (!Number.isFinite(raw) || raw < 1) {
      e.target.value = state.products[idx].price;
      showStatus(`Invalid price for "${state.products[idx].name.en}". Price must be at least ₹1.`, "err");
      return;
    }
    const val = Math.round(raw);
    state.products[idx].price = val;
    e.target.value = val;
    scheduleDraftSave();
    showStatus(`Updated price for "${state.products[idx].name.en}" to ₹${val}/${state.products[idx].unit} (unsaved draft).`);
  });

  $("#prodRows").addEventListener("click", e => {
    const editBtn = e.target.closest("[data-edit]");
    if (editBtn) { openProductDialog(Number(editBtn.dataset.edit)); return; }
    const delBtn = e.target.closest("[data-del]");
    if (delBtn) {
      const idx = Number(delBtn.dataset.del);
      const removed = state.products[idx];
      if (!confirm(`Remove "${removed.name.en}" from the catalog?`)) return;
      state.products.splice(idx, 1);
      if (removed.img && state.pendingImages[removed.img] && !state.products.some(p => p.img === removed.img)) {
        delete state.pendingImages[removed.img];
      }
      renderCategorySelects();
      renderProducts();
      scheduleDraftSave();
      showStatus(`Removed "${removed.name.en}" (unsaved draft).`);
    }
  });

  /* ---------- Product Add / Edit Dialog ---------- */
  const dlg = $("#prodDialog");
  const pf = $("#prodForm").elements;

  function openProductDialog(idx = -1) {
    editingIndex = idx;
    const isNew = idx === -1;
    $("#dlgTitle").textContent = isNew ? "Add New Product" : `Edit: ${state.products[idx].name.en}`;
    const p = isNew ? {
      id: "",
      cat: $("#admCatFilter").value !== "all" ? $("#admCatFilter").value : (state.cats[0]?.id || "grains"),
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
    pf.cat.value = state.cats.some(c => c.id === p.cat) ? p.cat : (state.cats[0]?.id || "");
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
    updateDialogPreview(p.img, p.imgV);
    dlg.showModal();
  }

  function updateDialogPreview(imgName, imgV = "") {
    const prev = $("#dlgPhotoPreview");
    if (imgName && state.pendingImages[imgName]) {
      prev.src = `data:image/jpeg;base64,${state.pendingImages[imgName]}`;
    } else if (imgName) {
      prev.src = `images/products/${encodeURIComponent(imgName)}.jpg${imgV ? `?v=${encodeURIComponent(imgV)}` : ""}`;
    } else {
      prev.removeAttribute("src");
    }
  }

  pf.id.addEventListener("input", () => {
    if (editingIndex === -1 && !pf.img.dataset.touched) {
      pf.img.value = pf.id.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
    }
  });
  pf.img.addEventListener("input", () => {
    pf.img.dataset.touched = "1";
    updateDialogPreview(pf.img.value.trim());
  });

  // Auto-resize uploaded image to 640x480 JPEG with validation
  $("#dlgPhotoFile").addEventListener("change", e => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMG_TYPES.has(file.type)) {
      alert("Please select a valid image file (JPG, PNG, WebP, or GIF).");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_IMG_BYTES) {
      alert("Image file is too large (max 15 MB). Please choose a smaller photo.");
      e.target.value = "";
      return;
    }
    if (!pf.img.value.trim() && pf.id.value.trim()) pf.img.value = pf.id.value.trim();
    let imgKey = (pf.img.value.trim() || "product-photo").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
    const usedByOther = state.products.some((p, i) => i !== editingIndex && p.img === imgKey);
    if (usedByOther && !confirm(`Another product already uses image "${imgKey}.jpg". Overwrite that shared image? Click Cancel to use a unique image name.`)) {
      let n = 2;
      while (state.products.some((p, i) => i !== editingIndex && p.img === `${imgKey}-${n}`)) n++;
      imgKey = `${imgKey}-${n}`;
    }
    pf.img.value = imgKey;

    const reader = new FileReader();
    reader.onerror = () => {
      alert("Failed to read the selected image file.");
      e.target.value = "";
    };
    reader.onload = () => {
      const im = new Image();
      im.onerror = () => {
        alert("Could not decode the selected image. Please try another JPG/PNG photo.");
        e.target.value = "";
      };
      im.onload = () => {
        try {
          const w = 640, h = 480;
          const canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext("2d");
          const scale = Math.max(w / im.width, h / im.height);
          const dw = im.width * scale, dh = im.height * scale;
          ctx.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
          state.pendingImages[imgKey] = dataUrl.split(",")[1];
          pf.img.dataset.uploadedAt = String(Date.now());
          $("#dlgPhotoPreview").src = dataUrl;
          scheduleDraftSave();
        } catch {
          alert("Image processing failed in browser canvas.");
        }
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
    if (isSavingProduct) return;
    isSavingProduct = true;
    try {
      const id = pf.id.value.trim().toLowerCase();
      if (!/^[a-z0-9-]+$/.test(id)) { alert("Product ID must use only lowercase letters, numbers, and hyphens."); return; }
      const duplicate = state.products.some((p, i) => p.id === id && i !== editingIndex);
      if (duplicate) { alert(`Product ID "${id}" already exists. Please use a unique ID.`); return; }

      if (!state.cats.some(c => c.id === pf.cat.value)) { alert("Please select a valid category."); return; }

      const priceRaw = Number(pf.price.value);
      if (!Number.isFinite(priceRaw) || priceRaw < 1) { alert("Please enter a valid price (₹1 or higher)."); return; }

      const sizes = [...new Set(
        pf.sizes.value.split(",").map(s => Number(s.trim())).filter(n => Number.isFinite(n) && n > 0)
      )].sort((a, b) => a - b);
      if (!sizes.length) { alert("Please enter at least one valid positive pack size (e.g. 0.5, 1, 2, 5)."); return; }

      const nameEn = pf.nameEn.value.trim();
      const nameTe = pf.nameTe.value.trim();
      if (!nameEn || !nameTe) { alert("Please enter both English and Telugu product names."); return; }

      const img = (pf.img.value.trim() || id).replace(/\.jpg$/i, "");
      if (!/^[a-z0-9-]+$/i.test(img)) { alert("Image file name should contain only letters, numbers, and hyphens."); return; }

      const existing = editingIndex >= 0 ? state.products[editingIndex] : null;
      const obj = {
        id,
        cat: pf.cat.value,
        name: { en: nameEn, te: nameTe },
        price: Math.round(priceRaw),
        unit: pf.unit.value === "L" ? "L" : "kg",
        sizes,
        about: { en: pf.aboutEn.value.trim(), te: pf.aboutTe.value.trim() },
        use: { en: pf.useEn.value.trim(), te: pf.useTe.value.trim() },
        store: { en: pf.storeEn.value.trim(), te: pf.storeTe.value.trim() },
        img
      };
      if (existing?.variants?.length) obj.variants = existing.variants;
      if (state.pendingImages[img]) {
        obj.imgV = pf.img.dataset.uploadedAt || String(Date.now());
      } else if (existing?.imgV && existing.img === img) {
        obj.imgV = existing.imgV;
      }
      if (pf.tipEn.value.trim() || pf.tipTe.value.trim()) {
        obj.tip = { en: pf.tipEn.value.trim(), te: pf.tipTe.value.trim() };
      }
      if (pf.keywords.value.trim()) obj.keywords = pf.keywords.value.trim();

      if (editingIndex === -1) state.products.push(obj);
      else state.products[editingIndex] = obj;

      dlg.close();
      renderCategorySelects();
      renderProducts();
      scheduleDraftSave();
      showStatus(`Saved "${obj.name.en}" (unsaved draft). Click "Publish Live to GitHub" when ready.`);
    } finally {
      isSavingProduct = false;
    }
  });

  /* ---------- Categories & FAQ ---------- */
  function renderCatsAndFaq() {
    $("#catRows").innerHTML = state.cats.map((c, i) => `
      <div class="item-card grid-2" data-cat-idx="${i}">
        <label>Category Name (English)<input value="${esc(c.name.en)}" data-cat-en="${i}" required></label>
        <label>Category Name (Telugu)<input value="${esc(c.name.te)}" data-cat-te="${i}" required></label>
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
    renderCategorySelects();
    renderProducts();
    scheduleDraftSave();
  });

  $("#faqRows").addEventListener("input", e => {
    const d = e.target.dataset;
    if (d.faqQe !== undefined) state.faq[d.faqQe].q.en = e.target.value;
    if (d.faqQt !== undefined) state.faq[d.faqQt].q.te = e.target.value;
    if (d.faqAe !== undefined) state.faq[d.faqAe].a.en = e.target.value;
    if (d.faqAt !== undefined) state.faq[d.faqAt].a.te = e.target.value;
    scheduleDraftSave();
  });

  $("#faqRows").addEventListener("click", e => {
    const btn = e.target.closest("[data-del-faq]");
    if (!btn) return;
    state.faq.splice(Number(btn.dataset.delFaq), 1);
    renderCatsAndFaq();
    scheduleDraftSave();
  });

  $("#btnAddFaq").addEventListener("click", () => {
    state.faq.push({ q: { en: "", te: "" }, a: { en: "", te: "" } });
    renderCatsAndFaq();
    scheduleDraftSave();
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
    scheduleDraftSave();
  }
  $("#shopForm").addEventListener("input", syncShopFromForm);

  /* ---------- Validation Before Publish ---------- */
  function validateAllBeforePublish() {
    const errors = [];
    const catIds = new Set();
    for (const c of state.cats) {
      if (!c.id || !c.name?.en?.trim() || !c.name?.te?.trim()) {
        errors.push(`Category "${c.id || "?"}" must have both English and Telugu names.`);
      }
      catIds.add(c.id);
    }
    const prodIds = new Set();
    for (const p of state.products) {
      if (!p.id || !/^[a-z0-9-]+$/.test(p.id)) errors.push(`Invalid product ID: "${p.id}".`);
      if (prodIds.has(p.id)) errors.push(`Duplicate product ID: "${p.id}".`);
      prodIds.add(p.id);
      if (!catIds.has(p.cat)) errors.push(`Product "${p.id}" references missing category "${p.cat}".`);
      if (!p.name?.en?.trim() || !p.name?.te?.trim()) errors.push(`Product "${p.id}" needs both English and Telugu names.`);
      if (!Number.isFinite(p.price) || p.price < 1) errors.push(`Product "${p.id}" has invalid price.`);
      if (!Array.isArray(p.sizes) || !p.sizes.length || p.sizes.some(s => !Number.isFinite(s) || s <= 0)) {
        errors.push(`Product "${p.id}" has invalid pack sizes.`);
      }
    }
    for (let i = 0; i < state.faq.length; i++) {
      const f = state.faq[i];
      if (!f.q?.en?.trim() || !f.a?.en?.trim()) errors.push(`FAQ #${i + 1} needs an English question and answer.`);
    }
    if (!state.shop.name?.trim()) errors.push("Shop name is required.");
    if (!/^\d{10,15}$/.test(state.shop.whatsapp || "")) errors.push("Valid WhatsApp number (digits with country code) is required.");
    return errors;
  }

  /* ---------- Manual Export (JSON + Pending Images) ---------- */
  function downloadBlob(filename, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const downloadJson = (filename, obj) => downloadBlob(filename, new Blob([toJson(obj)], { type: "application/json;charset=utf-8" }));

  $("#btnDlProducts").addEventListener("click", () => downloadJson("products.json", state.products));
  $("#btnDlCats").addEventListener("click", () => downloadJson("categories.json", state.cats));
  $("#btnDlFaq").addEventListener("click", () => downloadJson("faq.json", state.faq));
  $("#btnDlShop").addEventListener("click", () => downloadJson("shop.json", state.shop));

  $("#btnDownloadAll").addEventListener("click", () => {
    const exports = [
      () => downloadJson("products.json", state.products),
      () => downloadJson("categories.json", state.cats),
      () => downloadJson("faq.json", state.faq),
      () => downloadJson("shop.json", state.shop),
      ...Object.entries(state.pendingImages).map(([key, b64]) => () => {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        downloadBlob(`${key}.jpg`, new Blob([bytes], { type: "image/jpeg" }));
      })
    ];
    exports.forEach((fn, i) => setTimeout(fn, i * 220));
    showStatus(`Exported 4 JSON files${Object.keys(state.pendingImages).length ? " + pending product images" : ""}.`);
  });

  /* ---------- GitHub Atomic Publishing (Git Data API) ---------- */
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
    baseCommitSha = "";
    showStatus("GitHub settings saved in this browser.");
  });

  $("#btnClearGh").addEventListener("click", () => {
    try { sessionStorage.removeItem(GH_TOKEN_KEY); } catch { /* ignore */ }
    try {
      const raw = JSON.parse(localStorage.getItem(GH_KEY) || "null");
      if (raw && "token" in raw) {
        delete raw.token;
        localStorage.setItem(GH_KEY, JSON.stringify(raw));
      }
    } catch { /* ignore */ }
    gf.token.value = "";
    baseCommitSha = "";
    showStatus("Cleared saved GitHub token from this session.");
  });

  async function ghApi(cfg, path, method = "GET", body = null) {
    const url = path
      ? `https://api.github.com/repos/${cfg.repo}/${path}`
      : `https://api.github.com/repos/${cfg.repo}`;
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: {
          "Authorization": `Bearer ${cfg.token.replace(/\s+/g, "")}`,
          "Accept": "application/vnd.github+json",
          ...(body ? { "Content-Type": "application/json" } : {})
        },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch {
      throw new Error("Network connection failed while contacting GitHub.");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) throw new Error("GitHub authentication failed (check your token).");
      if ((res.status === 403 || res.status === 429) && res.headers.get("X-RateLimit-Remaining") === "0") {
        throw new Error("GitHub API rate limit exceeded. Please wait a few minutes and try again.");
      }
      if (res.status === 404) throw new Error("Repository or branch not found (check owner/repo and branch).");
      throw new Error(data.message || `GitHub HTTP ${res.status}`);
    }
    return data;
  }

  const fromBase64Utf8 = b64 => {
    const bin = atob(b64.replace(/\s+/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  };

  async function loadPublishedFromGitHub(cfg) {
    const ref = await ghApi(cfg, `git/ref/heads/${encodeURIComponent(cfg.branch)}`);
    const commitSha = ref.object?.sha;
    if (!commitSha) throw new Error("Could not read branch HEAD commit.");
    const commit = await ghApi(cfg, `git/commits/${commitSha}`);
    const treeSha = commit.tree?.sha;
    if (!treeSha) throw new Error("Could not read commit tree.");
    const tree = await ghApi(cfg, `git/trees/${treeSha}?recursive=1`);
    const byPath = Object.fromEntries((tree.tree || []).filter(t => t.type === "blob").map(t => [t.path, t.sha]));

    async function readJsonBlob(relPath) {
      const sha = byPath[`${cfg.prefix}${relPath}`];
      if (!sha) throw new Error(`Missing ${relPath} in repository revision ${commitSha.slice(0, 7)}.`);
      const blob = await ghApi(cfg, `git/blobs/${sha}`);
      return JSON.parse(fromBase64Utf8(blob.content));
    }

    const [shop, categories, products, faq] = await Promise.all([
      readJsonBlob("data/shop.json"),
      readJsonBlob("data/categories.json"),
      readJsonBlob("data/products.json"),
      readJsonBlob("data/faq.json")
    ]);
    window.SKNData.validateData(shop, categories, products, faq);
    return { commitSha, shop, categories, products, faq };
  }

  $("#btnTestGh").addEventListener("click", async () => {
    const cfg = currentGhFromForm();
    if (!cfg.repo || !cfg.token) { showStatus("Enter repository (owner/repo) and token first.", "err"); return; }
    try {
      const repoInfo = await ghApi(cfg, "");
      const ghData = await loadPublishedFromGitHub(cfg);
      if (!hasUnsavedChanges()) {
        publishedCommitSha = ghData.commitSha;
        baseCommitSha = ghData.commitSha;
        published = { shop: clone(ghData.shop), cats: clone(ghData.categories), products: clone(ghData.products), faq: clone(ghData.faq) };
        state = { shop: clone(ghData.shop), cats: clone(ghData.categories), products: clone(ghData.products), faq: clone(ghData.faq), pendingImages: {} };
        renderCategorySelects();
        renderProducts();
        renderCatsAndFaq();
        loadShopForm();
        updateDirtyUI();
      }
      saveGh(cfg);
      showStatus(`Connected to ${repoInfo.full_name} (branch: ${cfg.branch}, HEAD: ${ghData.commitSha.slice(0, 7)}).`);
    } catch (err) {
      showStatus(`GitHub connection failed: ${err.message}`, "err");
    }
  });

  async function findOrphanedImages(cfg, treeSha) {
    try {
      const treeData = await ghApi(cfg, `git/trees/${treeSha}?recursive=1`);
      const imgDir = `${cfg.prefix}images/products/`;
      const used = new Set([
        ...state.products.map(p => p.img),
        ...state.cats.map(c => c.thumb)
      ]);
      return (treeData.tree || [])
        .filter(item => item.type === "blob" && item.path.startsWith(imgDir) && /\.jpg$/i.test(item.path))
        .map(item => item.path.slice(imgDir.length).replace(/\.jpg$/i, ""))
        .filter(name => !used.has(name));
    } catch {
      return [];
    }
  }

  async function pollPagesDeployment(cfg, commitSha) {
    const maxAttempts = 12;
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise(r => setTimeout(r, 4000));
      try {
        const build = await ghApi(cfg, "pages/builds/latest");
        if (build.commit === commitSha && build.status === "built") {
          showStatus(`Website deployment successful! Commit ${commitSha.slice(0, 7)} is now live on GitHub Pages.`);
          return;
        }
        if (build.commit === commitSha && build.status === "errored") {
          showStatus(`Repository commit ${commitSha.slice(0, 7)} succeeded, but GitHub Pages deployment failed.`, "err");
          return;
        }
      } catch {
        showStatus(`Repository commit ${commitSha.slice(0, 7)} succeeded. Automatic deployment verification is unavailable — check GitHub Pages/Actions directly.`, "warn");
        return;
      }
    }
    showStatus(`Repository commit ${commitSha.slice(0, 7)} succeeded. Website deployment is still pending on GitHub Pages — check your live site shortly.`, "warn");
  }

  $("#btnPublish").addEventListener("click", async () => {
    if (isPublishing) return;
    const cfg = loadGh();
    if (!cfg.repo || !cfg.token) {
      $$(".adm-tab").find(t => t.dataset.tab === "github").click();
      showStatus("Please enter your GitHub repository & token in GitHub Publish Setup first (or use Export All Data).", "err");
      return;
    }

    const { files, images } = getChangedFiles();
    if (!files.length && !images.length) {
      showStatus("No changes to publish. Your draft already matches the published data.");
      return;
    }

    const valErrors = validateAllBeforePublish();
    if (valErrors.length) {
      showStatus(`Cannot publish: ${valErrors[0]}`, "err");
      return;
    }

    isPublishing = true;
    const btn = $("#btnPublish");
    btn.disabled = true;

    try {
      showStatus("Publishing in progress: verifying repository version...");
      const ref = await ghApi(cfg, `git/ref/heads/${encodeURIComponent(cfg.branch)}`);
      const headCommitSha = ref.object?.sha;
      if (!headCommitSha) throw new Error("Could not read branch HEAD commit.");

      if (!baseCommitSha) {
        const repoData = await loadPublishedFromGitHub(cfg);
        const matchesRepo =
          toJson(published.shop) === toJson(repoData.shop) &&
          toJson(published.cats) === toJson(repoData.categories) &&
          toJson(published.products) === toJson(repoData.products) &&
          toJson(published.faq) === toJson(repoData.faq);
        if (!matchesRepo) {
          throw new Error(`Publish conflict detected: your draft was based on an unverified or older revision (${repoData.commitSha.slice(0, 7)} has newer data). Your local draft is preserved. Export your data or discard & reload before publishing.`);
        }
        baseCommitSha = repoData.commitSha;
      }

      if (baseCommitSha !== headCommitSha) {
        throw new Error(`Publish conflict detected: repository was updated externally (${baseCommitSha.slice(0, 7)} → ${headCommitSha.slice(0, 7)}). Your local draft is preserved. Export your data or reload to merge before publishing.`);
      }

      const headCommit = await ghApi(cfg, `git/commits/${headCommitSha}`);
      const baseTreeSha = headCommit.tree?.sha;
      if (!baseTreeSha) throw new Error("Could not read base Git tree.");

      const orphaned = await findOrphanedImages(cfg, baseTreeSha);

      showStatus(`Publishing in progress: uploading ${files.length + images.length} changed file(s)...`);
      const treeEntries = [];

      for (const f of files) {
        const blob = await ghApi(cfg, "git/blobs", "POST", { content: f.content, encoding: "utf-8" });
        treeEntries.push({ path: `${cfg.prefix}${f.path}`, mode: "100644", type: "blob", sha: blob.sha });
      }
      for (const img of images) {
        const blob = await ghApi(cfg, "git/blobs", "POST", { content: img.base64, encoding: "base64" });
        treeEntries.push({ path: `${cfg.prefix}${img.path}`, mode: "100644", type: "blob", sha: blob.sha });
      }

      showStatus("Publishing in progress: creating atomic commit...");
      const newTree = await ghApi(cfg, "git/trees", "POST", { base_tree: baseTreeSha, tree: treeEntries });
      const newCommit = await ghApi(cfg, "git/commits", "POST", {
        message: `Admin: publish ${files.length} data file(s) and ${images.length} photo(s)`,
        tree: newTree.sha,
        parents: [headCommitSha]
      });

      await ghApi(cfg, `git/refs/heads/${encodeURIComponent(cfg.branch)}`, "PATCH", {
        sha: newCommit.sha,
        force: false
      });

      publishedCommitSha = newCommit.sha;
      baseCommitSha = newCommit.sha;
      published = {
        shop: clone(state.shop),
        cats: clone(state.cats),
        products: clone(state.products),
        faq: clone(state.faq)
      };
      state.pendingImages = {};
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      renderProducts();
      updateDirtyUI();

      const orphanNote = orphaned.length ? ` (Unused photos in repo: ${orphaned.join(", ")})` : "";
      showStatus(`Repository commit successful (${newCommit.sha.slice(0, 7)}). Website deployment pending on GitHub Pages...${orphanNote}`);
      pollPagesDeployment(cfg, newCommit.sha);
    } catch (err) {
      showStatus(`Publishing failed: ${err.message} Your local draft is preserved.`, "err");
    } finally {
      isPublishing = false;
      btn.disabled = false;
    }
  });

  /* ---------- Init ---------- */
  async function initAdmin() {
    if (initialized) return;
    initialized = true;
    loadGhForm();
    const cfg = loadGh();
    try {
      let data;
      let ghError = "";
      if (cfg.repo && cfg.token) {
        try {
          const ghData = await loadPublishedFromGitHub(cfg);
          publishedCommitSha = ghData.commitSha;
          baseCommitSha = ghData.commitSha;
          data = ghData;
        } catch (err) {
          ghError = err.message;
        }
      }
      if (!data) {
        data = await window.SKNData.loadAll({ revalidate: true, bustCache: true });
      }
      published = {
        shop: clone(data.shop),
        cats: clone(data.categories),
        products: clone(data.products),
        faq: clone(data.faq)
      };
      state = {
        shop: clone(data.shop),
        cats: clone(data.categories),
        products: clone(data.products),
        faq: clone(data.faq),
        pendingImages: {}
      };

      let recovered = false;
      let draftStale = false;
      try {
        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
        if (draft && draft.shop && Array.isArray(draft.cats) && Array.isArray(draft.products) && Array.isArray(draft.faq)) {
          state = {
            shop: draft.shop,
            cats: draft.cats,
            products: draft.products,
            faq: draft.faq,
            pendingImages: draft.pendingImages || {}
          };
          recovered = hasUnsavedChanges();
          if (recovered) {
            if (draft.baseCommitSha) {
              if (baseCommitSha && draft.baseCommitSha !== baseCommitSha) {
                draftStale = true;
              }
              baseCommitSha = draft.baseCommitSha;
            } else if (baseCommitSha) {
              baseCommitSha = "";
            }
          } else {
            localStorage.removeItem(DRAFT_KEY);
          }
        }
      } catch { /* corrupted draft ignored */ }

      renderCategorySelects();
      renderProducts();
      renderCatsAndFaq();
      loadShopForm();
      updateDirtyUI();

      if (recovered && draftStale) {
        showStatus("Recovered unpublished draft from an older repository revision. Publishing is blocked until you review/export or discard changes.", "warn");
      } else if (recovered) {
        showStatus("Recovered unpublished local draft changes from your previous session.", "warn");
      } else if (ghError) {
        showStatus(`Loaded from deployed site (GitHub sync skipped: ${ghError}).`, "warn");
      }
    } catch (err) {
      showStatus(`Failed to load shop data: ${err.message}`, "err");
    }
  }

  function clearSensitiveState() {
    clearTimeout(draftTimer);
    try { sessionStorage.removeItem(GH_TOKEN_KEY); } catch { /* ignore */ }
    try {
      const raw = JSON.parse(localStorage.getItem(GH_KEY) || "null");
      if (raw && "token" in raw) {
        delete raw.token;
        localStorage.setItem(GH_KEY, JSON.stringify(raw));
      }
    } catch { /* ignore */ }
    if (gf?.token) gf.token.value = "";
    published = { shop: {}, cats: [], products: [], faq: [] };
    state = { shop: {}, cats: [], products: [], faq: [], pendingImages: {} };
    editingIndex = -1;
    baseCommitSha = "";
    publishedCommitSha = "";
    initialized = false;
    if ($("#prodRows")) $("#prodRows").innerHTML = "";
    if ($("#catRows")) $("#catRows").innerHTML = "";
    if ($("#faqRows")) $("#faqRows").innerHTML = "";
    if ($("#statusBar")) $("#statusBar").hidden = true;
  }

  window.SKNAdminInit = initAdmin;
  window.SKNAdminClearSensitive = clearSensitiveState;
})();
