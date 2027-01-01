(function () {
  "use strict";
  let S = {}, P = [], CATS = [], FAQ = [];
  let byId = {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const FALLBACK_IMG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 480'%3E%3Crect width='640' height='480' fill='%23ecf6ee'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2314432f' font-family='sans-serif' font-size='26'%3ENatural Product%3C/text%3E%3C/svg%3E";

  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
  };

  let lang = store.get("skn-lang", "en") === "te" ? "te" : "en";
  let appState = "loading"; // "loading" | "ready" | "error"
  let isInitInFlight = false;
  let cat = "all";
  let cart = [];
  let cartNotices = []; // { key, vars }
  let pendingOrderId = "";
  let isSubmittingOrder = false;
  const chosen = {}; // product id -> {size, variant, customQty}
  const addressLabels = {
    door: "fDoor", address: "fAddress", landmark: "fLandmark", city: "fCity",
    mandal: "fMandal", district: "fDistrict", state: "fState"
  };
  const customerFields = ["name", "phone", ...Object.keys(addressLabels), "pin"];

  const t = (k, vars = {}) => (window.I18N[lang][k] ?? k).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? "");
  const L = o => (o ? o[lang] || o.en : "");
  const other = o => (lang === "en" ? o.te : o.en);
  const rs = n => "₹" + Math.round(n).toLocaleString("en-IN");
  const imgSrc = p => `images/products/${encodeURIComponent(p.img)}.jpg${p.imgV ? `?v=${encodeURIComponent(p.imgV)}` : ""}`;
  const priceOf = (p, size) => {
    if (size === "custom") return null;
    const raw = Number(p.price) * Number(size);
    if (!Number.isFinite(raw) || raw <= 0) return null;
    return Math.max(5, Math.round(raw / 5) * 5);
  };
  const roundMeasure = n => Math.round(n * 1000) / 1000;
  const sizeText = (p, size, customQty = "") => {
    if (size === "custom") return customQty ? `${t("customDefault")}: ${customQty}` : t("customOption");
    return size < 1 ? `${Math.round(size * 1000)} ${p.unit === "L" ? "ml" : "g"}` : `${size} ${p.unit === "L" ? "L" : "kg"}`;
  };
  const pick = p => chosen[p.id] || (chosen[p.id] = { size: p.sizes.includes(1) ? 1 : p.sizes[0], variant: 0, customQty: "" });
  const keyOf = i => i.size === "custom"
    ? `${i.id}|custom|${i.variant}|${(i.customQty || "").trim().toLowerCase()}`
    : `${i.id}|${i.size}|${i.variant}`;
  const inCart = i => cart.find(c => keyOf(c) === keyOf(i));
  const itemName = (i, l = lang) => {
    const p = byId[i.id], v = p.variants && p.variants[i.variant];
    return (p.name[l] || p.name.en) + (v ? ` - ${v[l] || v.en}` : "");
  };
  const wa = text => `https://wa.me/${S.whatsapp}?text=${encodeURIComponent(text)}`;

  function showToast(name) {
    const toast = $("#toast");
    $("#toastMsg").textContent = t("addedToast", { name });
    toast.hidden = false;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      $("#cartCount").animate([{ scale: 1 }, { scale: 1.3 }, { scale: 1 }], { duration: 280 });
    }
  }

  /* ---------- catalogue ---------- */
  function currentSelection(p) {
    const c = pick(p);
    return {
      id: p.id,
      size: c.size,
      variant: c.variant,
      customQty: c.size === "custom" ? (c.customQty.trim() || t("customDefault")) : ""
    };
  }

  function control(p, full = false) {
    const sel = currentSelection(p);
    const line = inCart(sel);
    return line
      ? `<div class="qty"><button type="button" data-step="-1" data-key="${esc(keyOf(sel))}" aria-label="${t("less")}">−</button><span aria-live="polite">${line.qty}</span><button type="button" data-step="1" data-key="${esc(keyOf(sel))}" aria-label="${t("more")}">+</button></div>`
      : `<button type="button" class="add" data-add="${p.id}">${full ? t("addToCart") : t("addShort")}</button>`;
  }

  /* Compact, uniform single-row pill dropdown for cards; 1-tap pills inside detail modal */
  function cardSelectors(p) {
    const c = pick(p);
    const variants = p.variants ? `<select class="select-pill" data-variant="${p.id}" aria-label="${t("variety")}">${p.variants.map((v, n) => `<option value="${n}" ${n === c.variant ? "selected" : ""}>${esc(L(v))}</option>`).join("")}</select>` : "";
    const sizeSelect = `<select class="select-pill" data-size="${p.id}" aria-label="${t("packSize")}">${
      p.sizes.map(s => `<option value="${s}" ${s === c.size ? "selected" : ""}>${sizeText(p, s)} — ${rs(priceOf(p, s))}</option>`).join("")
    }<option value="custom" ${c.size === "custom" ? "selected" : ""}>${t("customOption")} (${rs(p.price)}/${p.unit})</option></select>`;
    const customInput = c.size === "custom"
      ? `<input type="text" class="custom-qty" data-custom="${p.id}" value="${esc(c.customQty)}" placeholder="${esc(t("customPlaceholder"))}" aria-label="${esc(t("customOption"))}">`
      : "";
    return `<div class="pack-controls">${variants}${sizeSelect}${customInput}</div>`;
  }

  function modalSelectors(p) {
    const c = pick(p);
    const variants = p.variants ? `<select class="select-pill" data-variant="${p.id}" aria-label="${t("variety")}">${p.variants.map((v, n) => `<option value="${n}" ${n === c.variant ? "selected" : ""}>${esc(L(v))}</option>`).join("")}</select>` : "";
    const pills = `<div class="size-pills" role="group" aria-label="${t("packSize")}">${
      p.sizes.map(s => `<button type="button" class="size-pill" data-size-btn="${p.id}" data-size-val="${s}" aria-pressed="${s === c.size}">${sizeText(p, s)}</button>`).join("")
    }<button type="button" class="size-pill" data-size-btn="${p.id}" data-size-val="custom" aria-pressed="${c.size === "custom"}">${t("customOption")}</button></div>`;
    const customInput = c.size === "custom"
      ? `<input type="text" class="custom-qty" data-custom="${p.id}" value="${esc(c.customQty)}" placeholder="${esc(t("customPlaceholder"))}" aria-label="${esc(t("customOption"))}">`
      : "";
    return `<div class="pack-controls">${variants}${pills}${customInput}</div>`;
  }

  function priceHtml(p) {
    const c = pick(p);
    if (c.size === "custom") {
      return `${rs(p.price)} <small>/ ${p.unit} · ${t("customOption")}</small>`;
    }
    return `${rs(priceOf(p, c.size))} <small>/ ${sizeText(p, c.size)}</small>`;
  }

  function card(p) {
    const hasInCart = cart.some(i => i.id === p.id);
    return `<article class="product${hasInCart ? " is-in-cart" : ""}" data-card="${p.id}">
      <button type="button" class="photo" data-open="${p.id}" aria-label="${t("details")}: ${esc(L(p.name))}">
        <img src="${imgSrc(p)}" alt="${esc(p.name.en)}" loading="lazy" width="640" height="480" onerror="this.onerror=null;this.src='${FALLBACK_IMG}'">
        ${hasInCart ? `<span class="cart-tag">${t("inCartBadge")}</span>` : ""}
        <span class="info-fab" aria-hidden="true">i</span>
      </button>
      <div class="product-body">
        <div class="product-head">
          <h4 class="p-title"><button type="button" data-open="${p.id}">${esc(L(p.name))}</button></h4>
          <span class="alt">${esc(other(p.name))}</span>
        </div>
        ${cardSelectors(p)}
        <div class="card-foot">
          <div class="price">${priceHtml(p)}</div>
          <div class="buy">${control(p)}</div>
        </div>
      </div></article>`;
  }

  function renderGrid() {
    if (appState !== "ready") return;
    if (!P.length) {
      $("#catalog").innerHTML = `<div class="empty"><p>${esc(t("emptyCatalog"))}</p><a class="btn primary" data-wa="hello" target="_blank" rel="noopener">${esc(t("chat"))}</a></div>`;
      $("#noResult").hidden = true;
      $("#resultCount").textContent = t("showingCount", { n: 0 });
      $$("[data-wa]", $("#catalog")).forEach(a => { a.href = wa(t("helloMsg")); });
      return;
    }
    const q = $("#search").value.trim().toLowerCase();
    const list = P.filter(p => (cat === "all" || p.cat === cat) &&
      (!q || [p.name.en, p.name.te, p.keywords || "", ...(p.variants || []).flatMap(v => [v.en, v.te])].join(" ").toLowerCase().includes(q)));

    if (cat === "all" && !q) {
      $("#catalog").innerHTML = CATS.map(c => {
        const items = list.filter(p => p.cat === c.id);
        if (!items.length) return "";
        return `<div class="cat-group" data-group="${c.id}">
          <div class="cat-group-head">
            <h3>${esc(L(c.name))} <small>${items.length}</small></h3>
            ${items.length > 4 ? `<button type="button" class="cat-view-btn" data-cat="${c.id}">${t("viewAllCat")} (${items.length}) &rarr;</button>` : ""}
          </div>
          <div class="grid">${items.slice(0, 4).map(card).join("")}</div>
        </div>`;
      }).join("");
    } else {
      $("#catalog").innerHTML = `<div class="grid">${list.map(card).join("")}</div>`;
    }

    $("#noResult").hidden = list.length > 0;
    $("#resultCount").textContent = t("showingCount", { n: list.length });
  }

  function updateSelection(id) {
    const p = byId[id], c = pick(p);
    for (const root of $$(`[data-card="${id}"], [data-card-detail="${id}"]`)) {
      const size = $("[data-size]", root), variant = $("[data-variant]", root);
      if (size) size.value = c.size;
      if (variant) variant.value = c.variant;
      $$("[data-size-btn]", root).forEach(btn => btn.setAttribute("aria-pressed", btn.dataset.sizeVal === String(c.size)));
      const input = $("[data-custom]", root);
      if (c.size !== "custom") input?.remove();
      else if (!input) {
        const field = document.createElement("input");
        field.className = "custom-qty";
        field.dataset.custom = id;
        field.value = c.customQty;
        field.placeholder = t("customPlaceholder");
        field.setAttribute("aria-label", t("customOption"));
        $(".pack-controls", root).append(field);
      }
      $(".price", root).innerHTML = priceHtml(p);
      $(".buy", root).innerHTML = control(p, !!root.dataset.cardDetail);
    }
  }

  function refreshCard(id) {
    const el = $(`[data-card="${id}"]`);
    if (el) el.outerHTML = card(byId[id]);
  }

  function renderCategories() {
    if (appState !== "ready") return;
    const counts = P.reduce((a, p) => ((a[p.cat] = (a[p.cat] || 0) + 1), a), {});
    const allThumb = P[0]?.img || CATS[0]?.thumb || "";
    $("#catShowcase").innerHTML = [
      { id: "all", name: { en: t("catAll"), te: "అన్నీ" }, thumb: allThumb, n: P.length },
      ...CATS.map(c => ({ ...c, n: counts[c.id] || 0 }))
    ].map(c => `<button type="button" class="cat-tile" data-cat="${c.id}" aria-pressed="${c.id === cat}">
        <img src="images/products/${encodeURIComponent(c.thumb)}.jpg" alt="" loading="lazy" width="54" height="54" onerror="this.onerror=null;this.src='${FALLBACK_IMG}'">
        <span>${esc(L(c.name))}</span>
        <small>${c.n}</small>
      </button>`).join("");
  }

  /* ---------- product details ---------- */
  function openDetail(id) {
    if (appState !== "ready" || !Object.hasOwn(byId, id)) return;
    const p = byId[id], d = $("#detail");
    const block = (k, v) => v ? `<h4>${t(k)}</h4><p>${esc(L(v))}</p>` : "";
    d.dataset.id = id;
    d.innerHTML = `<button type="button" class="x" data-close aria-label="${t("close")}">&times;</button>
      <div class="sheet-grid">
        <img class="sheet-img" src="${imgSrc(p)}" alt="${esc(p.name.en)}" onerror="this.onerror=null;this.src='${FALLBACK_IMG}'">
        <div class="sheet-body" data-card-detail="${id}">
          <h3>${esc(L(p.name))} <span class="alt">${esc(other(p.name))}</span></h3>
          <div class="price" style="margin:6px 0 8px">${priceHtml(p)}</div>
          ${block("whatIs", p.about)}${block("howUse", p.use)}${block("howStore", p.store)}${block("goodKnow", p.tip)}
          <h4>${t("packSize")}</h4>${modalSelectors(p)}
          <div class="buy">${control(p, true)}</div>
          <p style="margin-top:12px"><a class="btn outline" target="_blank" rel="noopener" href="${wa(t("askMsg", { p: p.name.en + " (" + p.name.te + ")" }))}">${t("askWa")}</a></p>
        </div>
      </div>`;
    if (!d.open) d.showModal();
  }

  /* ---------- cart ---------- */
  const totals = () => {
    const sub = cart.reduce((a, i) => a + (i.size === "custom" ? 0 : priceOf(byId[i.id], i.size) * i.qty), 0);
    const measure = unit => roundMeasure(cart.reduce((sum, i) =>
      sum + (typeof i.size === "number" && byId[i.id].unit === unit ? i.size * i.qty : 0), 0));
    const kg = measure("kg"), litres = measure("L");
    const hasCustom = cart.some(i => i.size === "custom");
    const count = cart.reduce((a, i) => a + i.qty, 0);
    const mode = $("#orderForm").elements.delivery.value;
    return { sub, kg, litres, hasCustom, count, mode };
  };

  function renderCartNotices() {
    const box = $("#cartNotice");
    if (!cartNotices.length) { box.hidden = true; return; }
    $("#cartNoticeList").innerHTML = cartNotices.map(n => `<li>${esc(t(n.key, n.vars))}</li>`).join("");
    box.hidden = false;
  }

  function renderCart() {
    if (appState !== "ready") return;
    const x = totals();
    renderCartNotices();

    $("#cartEmpty").hidden = cart.length > 0;
    $("#cartFull").hidden = $("#cartFoot").hidden = cart.length === 0;
    $("#cartItems").innerHTML = cart.map(i => {
      const p = byId[i.id];
      const isCustom = i.size === "custom";
      const unitLabel = isCustom
        ? esc(sizeText(p, i.size, i.customQty))
        : `${sizeText(p, i.size)} · ${rs(priceOf(p, i.size))}`;
      const lineTotal = isCustom ? `<small class="alt">${t("customPriceLabel")}</small>` : rs(priceOf(p, i.size) * i.qty);
      return `<li><img src="${imgSrc(p)}" alt="" onerror="this.onerror=null;this.src='${FALLBACK_IMG}'">
        <div><b>${esc(itemName(i))}</b><div class="alt">${unitLabel}</div>
          <div class="qty"><button type="button" data-step="-1" data-key="${esc(keyOf(i))}" aria-label="${t("less")}">−</button><span>${i.qty}</span><button type="button" data-step="1" data-key="${esc(keyOf(i))}" aria-label="${t("more")}">+</button></div></div>
        <div class="line-end">${lineTotal}<br><button type="button" class="remove" data-remove="${esc(keyOf(i))}">${t("remove")}</button></div></li>`;
    }).join("");

    $("#addrFields").hidden = x.mode === "pickup";

    const itemsBillVal = x.hasCustom
      ? (x.sub > 0 ? `${rs(x.sub)} + ${t("customDefault")}` : t("customPriceLabel"))
      : rs(x.sub);
    const totalBillVal = x.hasCustom
      ? (x.sub > 0 ? t("totalPlusCustom", { total: rs(x.sub) }) : t("discussedWa"))
      : rs(x.sub);
    const deliveryVal = x.mode === "pickup" ? t("free") : t("discussedWa");
    const weightRow = x.kg > 0 ? `<dt>${t("weightLine")}</dt><dd>${x.kg} kg</dd>` : "";

    $("#bill").innerHTML = `<dt>${t("subtotal", { n: x.count })}</dt><dd>${itemsBillVal}</dd>
      ${weightRow}
      ${x.litres ? `<dt>${t("volumeLine")}</dt><dd>${x.litres} L</dd>` : ""}
      <dt>${t("deliveryCharge")}</dt><dd>${deliveryVal}</dd>
      <dt class="total">${t("total")}</dt><dd class="total">${totalBillVal}</dd>`;

    updatePreview();
    $("#cartCount").textContent = x.count;
    $("#cartCount").hidden = x.count === 0;
    if (x.count === 0) $("#toast").hidden = true;
    const mini = $("#miniCart");
    mini.hidden = x.count === 0;
    const miniTotal = x.sub > 0 ? rs(x.sub) + (x.hasCustom ? "+" : "") : t("customDefault");
    mini.textContent = t("viewCart", { n: x.count, total: miniTotal });
  }

  function change(id) {
    pendingOrderId = "";
    store.set("skn-cart", cart);
    $(".sent")?.remove();
    renderCart();
    refreshCard(id);
    const d = $("#detail");
    if (d.open && d.dataset.id === id) $(".buy", d).innerHTML = control(byId[id], true);
  }

  function step(key, by) {
    const line = cart.find(c => keyOf(c) === key);
    if (!line) return;
    line.qty = Math.min(999, line.qty + by);
    if (line.qty <= 0) cart = cart.filter(c => c !== line);
    change(line.id);
  }

  /* ---------- order ---------- */
  function generateOrderId() {
    if (!pendingOrderId) {
      const timePart = Date.now().toString(36).toUpperCase().slice(-5);
      const randPart = Math.random().toString(36).toUpperCase().slice(2, 6);
      pendingOrderId = `SKN-${timePart}-${randPart}`;
    }
    return pendingOrderId;
  }

  function orderMessage(f, includeId = true, { pricesUnverified = false } = {}) {
    const x = totals();
    const id = includeId ? generateOrderId() : "";
    const lines = cart.map((i, n) => {
      const p = byId[i.id];
      if (i.size === "custom") {
        return `${n + 1}. ${itemName(i, "en")} (${itemName(i, "te")})\n    Custom qty: ${i.customQty || "Custom"} x ${i.qty} (Rate: ${rs(p.price)}/${p.unit})`;
      }
      return `${n + 1}. ${itemName(i, "en")} (${itemName(i, "te")})\n    ${sizeText(p, i.size)} x ${i.qty} = ${rs(priceOf(p, i.size) * i.qty)}`;
    });
    const modeLine = x.mode === "pickup"
      ? "Delivery method: Offline Shop Pickup (A. Konduru)"
      : x.mode === "cargo"
        ? "Delivery method: Cargo / Parcel Logistics (charges to be discussed)"
        : "Delivery method: Home Delivery (charges to be discussed)";
    const estLine = x.hasCustom
      ? (x.sub > 0 ? `*Estimated standard items total: ${rs(x.sub)} + custom items*` : "*Pricing to be confirmed on WhatsApp*")
      : `*Estimated items total: ${rs(x.sub)}*`;

    return [
      includeId ? `*NEW ORDER - ${id}*` : "*NEW ORDER*", S.name, "",
      ...lines, "",
      x.kg > 0 ? `Standard pack weight: ${x.kg} kg` : "",
      x.litres ? `Standard pack volume: ${x.litres} L` : "",
      modeLine,
      estLine, "",
      `Name: ${f.name.value.trim()}`,
      `Phone: ${f.phone.value.trim()}`,
      ...(x.mode === "pickup" ? [] : [
        ...Object.entries(addressLabels).map(([field, label]) => `${window.I18N.en[label]}: ${f[field].value.trim()}`),
        `PIN code: ${f.pin.value.trim()}`
      ]),
      f.note.value.trim() ? `Note: ${f.note.value.trim()}` : "", "",
      pricesUnverified ? "Note: Latest catalog could not be verified online; prices are subject to confirmation." : "",
      "Please confirm availability, exact price, quantity and delivery/logistics."
    ].filter((l, n, a) => l !== "" || a[n - 1] !== "").join("\n");
  }

  function validate(f) {
    const pickup = f.delivery.value === "pickup";
    const rules = [
      ["name", v => v.length >= 2, "errName"],
      ["phone", v => /^(\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}$/.test(v), "errPhone"],
      ...(pickup ? [] : [
        ...Object.keys(addressLabels).map(field => [field, v => v.length > 0, "errAddress"]),
        ["pin", v => /^[1-9]\d{5}$/.test(v), "errPin"]
      ])
    ];
    let first = null, msg = "";
    customerFields.forEach(n => f[n].removeAttribute("aria-invalid"));
    rules.forEach(([n, ok, err]) => {
      if (ok(f[n].value.trim())) return;
      f[n].setAttribute("aria-invalid", "true");
      if (!first) {
        first = f[n];
        msg = addressLabels[n] ? t(err, { field: t(addressLabels[n]) }) : t(err);
      }
    });
    $("#formError").hidden = !first;
    $("#formError").textContent = msg;
    first?.focus();
    return !first;
  }

  async function placeOrder(e) {
    e.preventDefault();
    if (isSubmittingOrder) return;
    const f = e.target.elements;
    if (!cart.length) return;
    if (!validate(f)) return;
    isSubmittingOrder = true;
    const submitBtn = $('#orderForm button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    try {
      let pricesUnverified = false;
      try {
        const fresh = await window.SKNData.loadAll({ revalidate: true, bustCache: true });
        S = fresh.shop;
        CATS = fresh.categories;
        P = fresh.products;
        FAQ = fresh.faq;
        byId = Object.fromEntries(P.map(p => [p.id, p]));
        const changed = syncCartWithCatalog();
        if (changed) {
          pendingOrderId = "";
          if (cart.length > 0) cartNotices.push({ key: "cartRevalChanged", vars: {} });
          renderAll();
          $(".drawer-body").scrollTop = 0;
          return;
        }
      } catch {
        pricesUnverified = true;
        if (!cartNotices.some(n => n.key === "cartRevalFailed")) {
          cartNotices.push({ key: "cartRevalFailed", vars: {} });
        }
        renderCartNotices();
      }

      const msg = orderMessage(f, true, { pricesUnverified });
      if ($("#remember").checked) {
        const details = Object.fromEntries(customerFields.map(field => [field, f[field].value]));
        store.set("skn-customer", { remember: true, ...details });
        $("#forget").hidden = false;
      }
      window.open(wa(msg), "_blank", "noopener");

      $(".sent")?.remove();
      const box = document.createElement("div");
      box.className = "sent";
      box.setAttribute("role", "status");
      box.innerHTML = `<b>${t("sentTitle")}</b><p>${t("sentText", { phone: S.phoneDisplay })}</p>
        <a class="btn outline" target="_blank" rel="noopener" href="${wa(msg)}">${t("openWa")}</a>
        <button type="button" class="btn outline" data-copy>${t("copy")}</button>
        <button type="button" class="btn outline" data-clear>${t("clearCart")}</button>`;
      box.querySelector("[data-copy]").addEventListener("click", async ev => {
        try {
          await navigator.clipboard.writeText(msg);
          ev.target.textContent = t("copied");
        } catch {
          let field = box.querySelector("textarea");
          if (!field) {
            const label = document.createElement("label");
            label.textContent = t("manualCopy");
            field = document.createElement("textarea");
            field.readOnly = true;
            field.value = msg;
            label.append(field);
            box.append(label);
          }
          field.focus();
          field.select();
        }
      });
      $(".drawer-body").prepend(box);
      $(".drawer-body").scrollTop = 0;
    } finally {
      setTimeout(() => {
        isSubmittingOrder = false;
        if (submitBtn) submitBtn.disabled = false;
      }, 1200);
    }
  }

  const farmFrames = $$(".farm-frames img");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let farmScene = 0, farmTimer;
  async function showScene(next) {
    if (motion.matches || document.hidden) return;
    const frame = farmFrames[next];
    farmScene = next;
    if (frame.dataset.photo && !frame.hasAttribute("src")) {
      const path = `images/farm/${frame.dataset.photo}`;
      frame.parentElement.querySelector("source").srcset = path + "-portrait.webp";
      frame.sizes = "100vw";
      frame.srcset = `${path}-720.webp 720w, ${path}-1500.webp 1500w`;
      frame.src = path + "-1500.webp";
    }
    try { await frame.decode(); } catch { return; }
    if (farmScene !== next || motion.matches || document.hidden) return;
    farmFrames.forEach(image => image.classList.toggle("current", image === frame));
  }
  function scheduleFarm() {
    clearInterval(farmTimer);
    if (!motion.matches && !document.hidden) {
      farmTimer = setInterval(() => showScene((farmScene + 1) % farmFrames.length), 6500);
    }
  }
  document.addEventListener("visibilitychange", scheduleFarm);
  motion.addEventListener("change", scheduleFarm);
  scheduleFarm();

  /* ---------- static content ---------- */
  function renderShop() {
    if (appState !== "ready" || !S || !S.fssai) return;
    const f = S.fssai, done = !!f.registrationNo;
    $("#fssaiCard").innerHTML = `<span class="badge">${done ? t("fssaiDone") : t("fssaiPending")}</span>
      <h3 style="margin-top:12px">${t("fssaiTitle")}</h3>
      <dl>
        <dt>${t("business")}</dt><dd>${f.registeredName}</dd>
        ${done ? `<dt>${t("regNo")}</dt><dd>${f.registrationNo}</dd>` : ""}
        <dt>${t("refNo")}</dt><dd>${f.referenceNo}</dd>
        <dt>${t("appliedOn")}</dt><dd>${f.appliedOn}</dd>
        <dt>${t("premises")}</dt><dd>${L(S.address)}</dd>
      </dl>
      <a href="${f.verifyUrl}" target="_blank" rel="noopener">${t("verify")}</a>`;
    $("#ownerLine").textContent = S.owner;
    $("#addressLine").textContent = L(S.address);
    $("#dirBtn").href = S.mapsLink;
    $("#callBtn").href = `tel:+${S.whatsapp}`;
    $("#callBtn").textContent = S.phoneDisplay;
    $("#mailBtn").href = `mailto:${S.email}`;
    $("#mailBtn").textContent = S.email;
    $("#instaBtn").href = `https://www.instagram.com/${S.instagram}/`;
    $("#instaBtn").textContent = "@" + S.instagram;
    $$("[data-wa]").forEach(a => { a.href = wa(t("helloMsg")); });
    const vars = { phone: S.phoneDisplay };
    $("#faqList").innerHTML = FAQ.map(q => `<details><summary>${esc(L(q.q))}</summary><p>${esc(L(q.a)).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? "")}</p></details>`).join("");
  }

  function applyShellTranslations() {
    document.documentElement.lang = lang;
    $$("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
    $("#langBtn").textContent = lang === "en" ? "తెలుగు" : "English";
    $("#search").placeholder = t("search");
    $("#search").setAttribute("aria-label", t("search"));
  }

  function renderAll() {
    applyShellTranslations();
    if (appState !== "ready") return;
    $(".sent")?.remove();
    $("#formError").hidden = true;
    renderShop();
    renderCategories();
    renderGrid();
    renderCart();
  }

  /* ---------- events ---------- */
  const menu = $("#menuToggle");
  function setMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    $("#shopNav").classList.toggle("is-open", open);
  }
  menu.onclick = () => setMenu(menu.getAttribute("aria-expanded") !== "true");
  document.addEventListener("click", e => {
    if (e.target.closest("#shopNav a") || !e.target.closest("#shopNav, #menuToggle")) setMenu(false);
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
      setMenu(false);
      menu.focus();
    }
  });
  const openCart = () => {
    if (appState !== "ready") return;
    $("#detail").close(); $("#toast").hidden = true; renderCart(); $("#cart").showModal();
  };

  document.addEventListener("click", e => {
    if (e.target.matches("dialog")) { e.target.close(); return; } // backdrop
    const b = e.target.closest("button, a");
    if (!b) return;
    const d = b.dataset;
    if (b.id === "langBtn") { lang = lang === "en" ? "te" : "en"; store.set("skn-lang", lang); renderAll(); return; }
    if ("close" in d) { b.closest("dialog")?.close(); return; }
    if (appState !== "ready") return;
    if (d.open) openDetail(d.open);
    else if (d.sizeBtn) {
      const id = d.sizeBtn;
      const val = d.sizeVal === "custom" ? "custom" : Number(d.sizeVal);
      pick(byId[id]).size = val;
      const inDetail = b.closest("#detail");
      updateSelection(id);
      if (val === "custom") {
        const inp = $(inDetail ? `#detail [data-custom="${id}"]` : `[data-card="${id}"] [data-custom="${id}"]`);
        inp?.focus();
      }
    }
    else if (d.add) {
      const p = byId[d.add];
      const sel = currentSelection(p);
      const existing = inCart(sel);
      if (existing) existing.qty = Math.min(999, existing.qty + 1);
      else cart.push({
        ...sel,
        qty: 1,
        unitPrice: p.price,
        packPrice: priceOf(p, sel.size),
        nameSnapshot: itemName(sel, lang)
      });
      change(p.id);
      showToast(L(p.name));
    }
    else if (d.step) step(d.key, Number(d.step));
    else if (d.remove) { const line = cart.find(c => keyOf(c) === d.remove); if (line) { cart = cart.filter(c => c !== line); change(line.id); } }
    else if ("clear" in d) { cart = []; pendingOrderId = ""; store.set("skn-cart", cart); $(".sent")?.remove(); renderGrid(); renderCart(); }
    else if (d.cat) {
      cat = d.cat;
      $$("#catShowcase [data-cat]").forEach(tile => tile.setAttribute("aria-pressed", String(tile.dataset.cat === cat)));
      renderGrid();
      if (b.classList.contains("cat-view-btn")) {
        $("#products").scrollIntoView();
        $(`#catShowcase [data-cat="${cat}"]`).focus({ preventScroll: true });
      } else if (matchMedia("(min-width: 960px)").matches) {
        $("#products").scrollIntoView();
      }
    }
    else if ("close" in d) b.closest("dialog").close();
    else if (b.id === "cartBtn" || b.id === "miniCart" || b.id === "toastBtn") openCart();
    else if (b.id === "emptyBrowse") { $("#cart").close(); $("#products").scrollIntoView(); }
  });

  document.addEventListener("change", e => {
    if (appState !== "ready") return;
    const d = e.target.dataset;
    const id = d.size || d.variant;
    if (id) {
      const c = pick(byId[id]);
      if (d.size) c.size = e.target.value === "custom" ? "custom" : Number(e.target.value);
      else c.variant = Number(e.target.value);
      const inDetail = e.target.closest("#detail");
      updateSelection(id);
      if (d.size && c.size === "custom") {
        const inp = $(inDetail ? `#detail [data-custom="${id}"]` : `[data-card="${id}"] [data-custom="${id}"]`);
        inp?.focus();
      }
    } else if (e.target.name === "delivery") { $("#formError").hidden = true; renderCart(); }
  });

  document.addEventListener("input", e => {
    if (appState !== "ready") return;
    const id = e.target.dataset.custom;
    if (!id) return;
    const p = byId[id];
    pick(p).customQty = e.target.value;
    const cardBuy = $(`[data-card="${id}"] .buy`);
    if (cardBuy) cardBuy.innerHTML = control(p);
    const det = $("#detail");
    if (det.open && det.dataset.id === id) {
      $(".buy", det).innerHTML = control(p, true);
      const otherInput = e.target.closest("#detail")
        ? $(`[data-card="${id}"] [data-custom="${id}"]`)
        : $(`[data-custom="${id}"]`, det);
      if (otherInput) otherInput.value = e.target.value;
    }
  });

  $("#search").addEventListener("input", () => { if (appState === "ready") renderGrid(); });
  function updatePreview() {
    if (appState === "ready" && $("#draftPreview").open) $("#draftText").textContent = orderMessage($("#orderForm").elements, false);
  }
  $("#draftPreview").addEventListener("toggle", updatePreview);
  $("#orderForm").addEventListener("input", updatePreview);
  $("#resetCatalog").onclick = () => {
    if (appState !== "ready") return;
    cat = "all";
    $("#search").value = "";
    renderCategories();
    renderGrid();
    $("#search").focus();
  };
  $("#orderForm").addEventListener("submit", placeOrder);

  const saved = store.get("skn-customer", null);
  function forgetCustomer() {
    try { localStorage.removeItem("skn-customer"); } catch { /* storage unavailable */ }
    $("#forget").hidden = true;
    $("#remember").checked = false;
  }
  if (saved?.remember === true) {
    $("#remember").checked = true;
    $("#forget").hidden = false;
    customerFields.forEach(k => { if (typeof saved[k] === "string") $("#orderForm").elements[k].value = saved[k]; });
  } else if (saved) forgetCustomer();
  $("#remember").onchange = e => { if (!e.target.checked) forgetCustomer(); };
  $("#forget").onclick = () => {
    forgetCustomer();
    customerFields.forEach(k => { $("#orderForm").elements[k].value = ""; });
    $(".sent")?.remove();
    updatePreview();
    $("#orderForm").elements.name.focus();
  };
  function syncCartWithCatalog() {
    const savedCart = store.get("skn-cart", []);
    if (!Array.isArray(savedCart)) { cart = []; return; }
    const nextCart = [];
    const notices = [];
    let changed = false;

    for (const raw of savedCart) {
      if (!raw || typeof raw !== "object" || !raw.id) { changed = true; continue; }
      const p = Object.hasOwn(byId, raw.id) ? byId[raw.id] : null;
      const label = raw.nameSnapshot || (p ? p.name[lang] || p.name.en : raw.id);
      if (!p) {
        notices.push({ key: "cartItemRemoved", vars: { name: label } });
        changed = true;
        continue;
      }
      const variant = raw.variant ?? 0;
      if (!Number.isInteger(variant) || variant < 0 || variant >= (p.variants?.length || 1)) {
        notices.push({ key: "cartVariantRemoved", vars: { name: label } });
        changed = true;
        continue;
      }
      if (raw.size !== "custom" && !p.sizes.includes(raw.size)) {
        notices.push({ key: "cartSizeRemoved", vars: { name: label, size: sizeText(p, raw.size) } });
        changed = true;
        continue;
      }
      if (!Number.isInteger(raw.qty) || raw.qty <= 0 || raw.qty > 999) { changed = true; continue; }
      if (raw.customQty != null && typeof raw.customQty !== "string") { changed = true; continue; }

      const currentPackPrice = priceOf(p, raw.size);
      if (raw.size !== "custom" && typeof raw.packPrice === "number" && raw.packPrice !== currentPackPrice) {
        notices.push({
          key: "cartPriceUpdated",
          vars: { name: itemName({ id: raw.id, variant }, lang), oldPrice: rs(raw.packPrice), newPrice: rs(currentPackPrice) }
        });
        changed = true;
      }

      nextCart.push({
        id: raw.id,
        size: raw.size,
        variant,
        customQty: raw.customQty || "",
        qty: raw.qty,
        unitPrice: p.price,
        packPrice: currentPackPrice,
        nameSnapshot: itemName({ id: raw.id, variant }, lang)
      });
    }

    cart = nextCart;
    cartNotices = notices;
    if (changed) store.set("skn-cart", cart);
    return changed;
  }

  $("#dismissNotice").addEventListener("click", () => {
    cartNotices = [];
    renderCartNotices();
  });

  async function initStorefront({ maxAttempts = 3 } = {}) {
    if (isInitInFlight) return;
    isInitInFlight = true;
    appState = "loading";
    $("#loadError").hidden = true;
    $("#loadingState").hidden = false;
    $("#retryLoad").disabled = true;
    applyShellTranslations();

    try {
      let lastErr = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const data = await window.SKNData.loadAll({ revalidate: true, bustCache: attempt > 1 });
          S = data.shop;
          CATS = data.categories;
          P = data.products;
          FAQ = data.faq;
          byId = Object.fromEntries(P.map(p => [p.id, p]));
          appState = "ready";
          $("#loadingState").hidden = true;
          $("#loadError").hidden = true;
          syncCartWithCatalog();
          renderAll();
          return;
        } catch (err) {
          lastErr = err;
          if (attempt < maxAttempts) {
            await new Promise(r => setTimeout(r, 350 * attempt));
          }
        }
      }
      throw lastErr || new Error("Catalog load failed");
    } catch {
      appState = "error";
      $("#loadingState").hidden = true;
      $("#loadError").hidden = false;
      $("#catalog").innerHTML = "";
      $("#resultCount").textContent = "";
      applyShellTranslations();
    } finally {
      isInitInFlight = false;
      $("#retryLoad").disabled = false;
    }
  }

  $("#retryLoad").addEventListener("click", () => initStorefront({ maxAttempts: 2 }));
  initStorefront();
})();
