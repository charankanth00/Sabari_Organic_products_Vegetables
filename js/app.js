(function () {
  "use strict";
  const S = window.SHOP, P = window.PRODUCTS, CATS = window.CATEGORIES;
  const byId = Object.fromEntries(P.map(p => [p.id, p]));
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
  };

  let lang = store.get("skn-lang", "en");
  let cat = "all";
  let cart = store.get("skn-cart", []).filter(i => byId[i.id] && byId[i.id].sizes.includes(i.size));
  const chosen = {}; // product id -> {size, variant}

  const t = (k, vars = {}) => (window.I18N[lang][k] ?? k).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? "");
  const L = o => (o ? o[lang] || o.en : "");
  const other = o => (lang === "en" ? o.te : o.en);
  const rs = n => "₹" + Math.round(n).toLocaleString("en-IN");
  const priceOf = (p, size) => Math.round((p.price * size) / 5) * 5;
  const sizeText = (p, size) => size < 1 ? `${Math.round(size * 1000)} ${p.unit === "L" ? "ml" : "g"}` : `${size} ${p.unit === "L" ? "L" : "kg"}`;
  const pick = p => chosen[p.id] || (chosen[p.id] = { size: p.sizes.includes(1) ? 1 : p.sizes[p.sizes.length - 1], variant: 0 });
  const keyOf = i => `${i.id}|${i.size}|${i.variant}`;
  const inCart = i => cart.find(c => keyOf(c) === keyOf(i));
  const itemName = (i, l = lang) => {
    const p = byId[i.id], v = p.variants && p.variants[i.variant];
    return (p.name[l] || p.name.en) + (v ? ` - ${v[l] || v.en}` : "");
  };
  const wa = text => `https://wa.me/${S.whatsapp}?text=${encodeURIComponent(text)}`;

  /* ---------- catalogue ---------- */
  function control(p) {
    const sel = { id: p.id, ...pick(p) };
    const line = inCart(sel);
    return line
      ? `<div class="qty"><button type="button" data-step="-1" data-key="${keyOf(sel)}" aria-label="${t("less")}">−</button><span aria-live="polite">${line.qty}</span><button type="button" data-step="1" data-key="${keyOf(sel)}" aria-label="${t("more")}">+</button></div>`
      : `<button type="button" class="add" data-add="${p.id}">${t("addToCart")}</button>`;
  }

  function selectors(p) {
    const c = pick(p);
    const variants = p.variants ? `<select data-variant="${p.id}" aria-label="${t("variety")}">${p.variants.map((v, n) => `<option value="${n}" ${n === c.variant ? "selected" : ""}>${L(v)}</option>`).join("")}</select>` : "";
    return `${variants}<select data-size="${p.id}" aria-label="${t("packSize")}">${p.sizes.map(s => `<option value="${s}" ${s === c.size ? "selected" : ""}>${sizeText(p, s)} - ${rs(priceOf(p, s))}</option>`).join("")}</select>`;
  }

  function card(p) {
    return `<article class="product" data-card="${p.id}">
      <button type="button" class="photo" data-open="${p.id}" aria-label="${t("details")}: ${L(p.name)}"><img src="images/products/${p.img}.jpg" alt="${p.name.en}" loading="lazy" width="640" height="480"></button>
      <div class="product-body">
        <h3>${L(p.name)}</h3><span class="alt">${other(p.name)}</span>
        <button type="button" class="more" data-open="${p.id}">${t("details")}</button>
        <div class="price">${rs(priceOf(p, pick(p).size))} <small>/ ${sizeText(p, pick(p).size)}</small></div>
        ${selectors(p)}
        <div class="buy">${control(p)}</div>
      </div></article>`;
  }

  function renderGrid() {
    const q = $("#search").value.trim().toLowerCase();
    const list = P.filter(p => (cat === "all" || p.cat === cat) &&
      (!q || [p.name.en, p.name.te, p.keywords || "", ...(p.variants || []).flatMap(v => [v.en, v.te])].join(" ").toLowerCase().includes(q)));
    $("#grid").innerHTML = list.map(card).join("");
    $("#noResult").hidden = list.length > 0;
  }

  function refreshCard(id) {
    const el = $(`[data-card="${id}"]`);
    if (el) el.outerHTML = card(byId[id]);
  }

  function renderChips() {
    $("#chips").innerHTML = [{ id: "all", name: { en: "All", te: "అన్నీ" } }, ...CATS]
      .map(c => `<button type="button" class="chip" data-cat="${c.id}" aria-pressed="${c.id === cat}">${L(c.name)}</button>`).join("");
  }

  /* ---------- product details ---------- */
  function openDetail(id) {
    const p = byId[id], d = $("#detail");
    const block = (k, v) => v ? `<h4>${t(k)}</h4><p>${L(v)}</p>` : "";
    d.dataset.id = id;
    d.innerHTML = `<button type="button" class="x" data-close aria-label="${t("close")}">&times;</button>
      <img class="sheet-img" src="images/products/${p.img}.jpg" alt="${p.name.en}">
      <div class="sheet-body" data-card-detail="${id}">
        <h3>${L(p.name)} <span class="alt">${other(p.name)}</span></h3>
        ${block("whatIs", p.about)}${block("howUse", p.use)}${block("howStore", p.store)}${block("goodKnow", p.tip)}
        <h4>${t("packSize")}</h4>${selectors(p)}
        <div class="buy">${control(p)}</div>
        <p style="margin-top:12px"><a class="btn outline" target="_blank" rel="noopener" href="${wa(t("askMsg", { p: p.name.en + " (" + p.name.te + ")" }))}">${t("askWa")}</a></p>
      </div>`;
    if (!d.open) d.showModal();
  }

  /* ---------- cart ---------- */
  const totals = () => {
    const sub = cart.reduce((a, i) => a + priceOf(byId[i.id], i.size) * i.qty, 0);
    const kg = Math.round(cart.reduce((a, i) => a + i.size * i.qty, 0) * 100) / 100;
    const count = cart.reduce((a, i) => a + i.qty, 0);
    const mode = $("#orderForm").elements.delivery.value;
    const charge = mode === "pickup" ? 0 : S.delivery.charge;
    return { sub, kg, count, mode, charge, total: sub + charge };
  };

  function renderCart() {
    const x = totals();
    const homeOk = x.kg >= S.delivery.homeMinKg;

    $("#cartEmpty").hidden = cart.length > 0;
    $("#cartFull").hidden = $("#cartFoot").hidden = cart.length === 0;
    $("#cartItems").innerHTML = cart.map(i => {
      const p = byId[i.id];
      return `<li><img src="images/products/${p.img}.jpg" alt="">
        <div><b>${itemName(i)}</b><div class="alt">${sizeText(p, i.size)} · ${rs(priceOf(p, i.size))}</div>
          <div class="qty"><button type="button" data-step="-1" data-key="${keyOf(i)}" aria-label="${t("less")}">−</button><span>${i.qty}</span><button type="button" data-step="1" data-key="${keyOf(i)}" aria-label="${t("more")}">+</button></div></div>
        <div class="line-end">${rs(priceOf(p, i.size) * i.qty)}<br><button type="button" class="remove" data-remove="${keyOf(i)}">${t("remove")}</button></div></li>`;
    }).join("");

    $("#homeHint").innerHTML = `${t("chargeLine", { c: rs(S.delivery.charge) })}<br>${homeOk ? t("homeOk", { kg: x.kg }) : t("homeNeed", { min: S.delivery.homeMinKg, more: Math.round((S.delivery.homeMinKg - x.kg) * 100) / 100 })}`;
    const meter = $("#meter");
    meter.hidden = x.mode === "pickup";
    meter.firstElementChild.style.width = Math.min(100, (x.kg / S.delivery.homeMinKg) * 100) + "%";

    $("#addrFields").hidden = x.mode === "pickup";
    $("#bill").innerHTML = `<dt>${t("subtotal", { n: x.count, kg: x.kg })}</dt><dd>${rs(x.sub)}</dd>
      <dt>${t("deliveryCharge")}</dt><dd>${x.charge ? rs(x.charge) : t("free")}</dd>
      <dt class="total">${t("total")}</dt><dd class="total">${rs(x.total)}</dd>`;

    $("#cartCount").textContent = x.count;
    $("#cartCount").hidden = x.count === 0;
    const mini = $("#miniCart");
    mini.hidden = x.count === 0;
    mini.textContent = t("viewCart", { n: x.count, total: rs(x.sub) });
  }

  function change(id) {
    store.set("skn-cart", cart);
    $(".sent")?.remove();
    renderCart();
    refreshCard(id);
    const d = $("#detail");
    if (d.open && d.dataset.id === id) $(".buy", d).innerHTML = control(byId[id]);
  }

  function step(key, by) {
    const line = cart.find(c => keyOf(c) === key);
    if (!line) return;
    line.qty = Math.min(999, line.qty + by);
    if (line.qty <= 0) cart = cart.filter(c => c !== line);
    change(line.id);
  }

  /* ---------- order ---------- */
  function orderMessage(f) {
    const x = totals();
    const id = "SKN-" + Date.now().toString(36).toUpperCase().slice(-6);
    const lines = cart.map((i, n) => {
      const p = byId[i.id];
      return `${n + 1}. ${itemName(i, "en")} (${itemName(i, "te")})\n    ${sizeText(p, i.size)} x ${i.qty} = ${rs(priceOf(p, i.size) * i.qty)}`;
    });
    return [
      `*NEW ORDER - ${id}*`, S.name, "",
      ...lines, "",
      `Items total: ${rs(x.sub)} (${x.kg} kg)`,
      x.mode === "pickup" ? "Pickup from shop" : `Home delivery charges: ${rs(x.charge)}`,
      `*Total: ${rs(x.total)}*`, "",
      `Name: ${f.name.value.trim()}`,
      `Phone: ${f.phone.value.trim()}`,
      x.mode === "pickup" ? "" : `Address: ${f.address.value.trim()} - ${f.pin.value.trim()}`,
      f.note.value.trim() ? `Note: ${f.note.value.trim()}` : "", "",
      "Please confirm availability, price and payment."
    ].filter((l, n, a) => l !== "" || a[n - 1] !== "").join("\n");
  }

  function validate(f) {
    const pickup = f.delivery.value === "pickup";
    const rules = [
      ["name", v => v.length >= 2, "errName"],
      ["phone", v => /^(\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}$/.test(v), "errPhone"],
      ...(pickup ? [] : [["address", v => v.length >= 8, "errAddress"], ["pin", v => /^[1-9]\d{5}$/.test(v), "errPin"]])
    ];
    let first = null, msg = "";
    ["name", "phone", "address", "pin"].forEach(n => f[n].removeAttribute("aria-invalid"));
    rules.forEach(([n, ok, err]) => {
      if (ok(f[n].value.trim())) return;
      f[n].setAttribute("aria-invalid", "true");
      if (!first) { first = f[n]; msg = t(err); }
    });
    $("#formError").hidden = !first;
    $("#formError").textContent = msg;
    first?.focus();
    return !first;
  }

  function placeOrder(e) {
    e.preventDefault();
    const f = e.target.elements;
    if (!cart.length) return;
    const x = totals();
    if (x.mode === "home" && x.kg < S.delivery.homeMinKg) {
      $("#formError").textContent = t("errMin", { min: S.delivery.homeMinKg, more: Math.round((S.delivery.homeMinKg - x.kg) * 100) / 100 });
      $("#formError").hidden = false;
      return;
    }
    if (!validate(f)) return;
    const msg = orderMessage(f);
    store.set("skn-customer", { name: f.name.value, phone: f.phone.value, address: f.address.value, pin: f.pin.value });
    window.open(wa(msg), "_blank", "noopener");

    $(".sent")?.remove();
    const box = document.createElement("div");
    box.className = "sent";
    box.setAttribute("role", "status");
    box.innerHTML = `<b>${t("sentTitle")}</b><p>${t("sentText", { phone: S.phoneDisplay })}</p>
      <a class="btn outline" target="_blank" rel="noopener" href="${wa(msg)}">${t("openWa")}</a>
      <button type="button" class="btn outline" data-copy>${t("copy")}</button>
      <button type="button" class="btn outline" data-clear>${t("clearCart")}</button>`;
    box.querySelector("[data-copy]").addEventListener("click", ev => {
      navigator.clipboard?.writeText(msg).then(() => { ev.target.textContent = t("copied"); });
    });
    $(".drawer-body").prepend(box);
    $(".drawer-body").scrollTop = 0;
  }

  /* ---------- static content ---------- */
  function renderShop() {
    const f = S.fssai, done = !!f.registrationNo;
    $("#fssaiChip").textContent = done ? `FSSAI Reg. No. ${f.registrationNo}` : t("chipApplied", { ref: f.referenceNo });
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
    $("#factHome").textContent = t("homeFact", { min: S.delivery.homeMinKg, c: rs(S.delivery.charge) });
    $("#ownerLine").textContent = `${S.owner} · ${S.phoneDisplay}`;
    $("#addressLine").textContent = L(S.address);
    $("#dirBtn").href = S.mapsLink;
    const mapSrc = `https://maps.google.com/maps?q=${encodeURIComponent(S.mapsQuery)}&z=14&hl=${lang}&output=embed`;
    if ($("#map").getAttribute("src") !== mapSrc) $("#map").src = mapSrc;
    $("#callBtn").href = `tel:+${S.whatsapp}`;
    $$("[data-wa]").forEach(a => { a.href = wa(t("helloMsg")); });
    const vars = { min: S.delivery.homeMinKg, c: rs(S.delivery.charge), phone: S.phoneDisplay };
    $("#faqList").innerHTML = window.FAQ.map(q => `<details><summary>${L(q.q)}</summary><p>${L(q.a).replace(/\{(\w+)\}/g, (_, v) => vars[v])}</p></details>`).join("");
  }

  function renderAll() {
    document.documentElement.lang = lang;
    $$("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
    $("#langBtn").textContent = lang === "en" ? "తెలుగు" : "English";
    $("#search").placeholder = t("search");
    $("#search").setAttribute("aria-label", t("search"));
    $(".sent")?.remove();
    $("#formError").hidden = true;
    renderShop();
    renderChips();
    renderGrid();
    renderCart();
  }

  /* ---------- events ---------- */
  const openCart = () => { $("#detail").close(); renderCart(); $("#cart").showModal(); };

  document.addEventListener("click", e => {
    if (e.target.matches("dialog")) { e.target.close(); return; } // backdrop
    const b = e.target.closest("button, a");
    if (!b) return;
    const d = b.dataset;
    if (d.open) openDetail(d.open);
    else if (d.add) { const p = byId[d.add]; cart.push({ id: p.id, ...pick(p), qty: 1 }); change(p.id); }
    else if (d.step) step(d.key, Number(d.step));
    else if (d.remove) { const line = cart.find(c => keyOf(c) === d.remove); cart = cart.filter(c => c !== line); change(line.id); }
    else if ("clear" in d) { cart = []; store.set("skn-cart", cart); $(".sent")?.remove(); renderGrid(); renderCart(); }
    else if (d.cat) { cat = d.cat; renderChips(); renderGrid(); }
    else if ("close" in d) b.closest("dialog").close();
    else if (b.id === "cartBtn" || b.id === "miniCart") openCart();
    else if (b.id === "langBtn") { lang = lang === "en" ? "te" : "en"; store.set("skn-lang", lang); renderAll(); }
  });

  document.addEventListener("change", e => {
    const d = e.target.dataset;
    const id = d.size || d.variant;
    if (id) {
      pick(byId[id])[d.size ? "size" : "variant"] = Number(e.target.value);
      const inDetail = e.target.closest("#detail");
      refreshCard(id);
      if (inDetail) openDetail(id);
    } else if (e.target.name === "delivery") { $("#formError").hidden = true; renderCart(); }
  });

  $("#search").addEventListener("input", renderGrid);
  $("#orderForm").addEventListener("submit", placeOrder);

  const saved = store.get("skn-customer", {});
  Object.entries(saved).forEach(([k, v]) => { const el = $("#orderForm").elements[k]; if (el) el.value = v; });
  renderAll();
})();
