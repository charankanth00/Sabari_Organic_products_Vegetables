import base64
import hashlib
import http.server
import json
import os
import re
import socketserver
import struct
import threading
import time
import zlib
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
os.chdir(ROOT)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
port = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{port}"


def make_tiny_png(path):
    def chunk(tag, data):
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    ihdr = struct.pack("!IIBBBBB", 2, 2, 8, 2, 0, 0, 0)
    raw = b"\x00\x20\x80\x40\x20\x80\x40\x00\x20\x80\x40\x20\x80\x40"
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


tmp_png = Path(os.environ.get("TEMP", ".")) / "skn_regression_img.png"
make_tiny_png(tmp_png)

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    if not cond:
        raise AssertionError(f"FAIL: {name} - {detail}")


def b64_json(obj):
    return base64.b64encode((json.dumps(obj, indent=2) + "\n").encode("utf-8")).decode("ascii")


TEST_PASS = "isolated-test-pass"
TEST_SALT = "00112233445566778899aabbccddeeff"
TEST_HASH = hashlib.pbkdf2_hmac("sha256", TEST_PASS.encode("utf-8"), bytes.fromhex(TEST_SALT), 100000).hex()
TEST_LOCK_JS = f'window.SKN_ADMIN_LOCK = {json.dumps({"salt": TEST_SALT, "iterations": 100000, "hash": TEST_HASH})};'
ADMIN_AUTH_SRC = (ROOT / "js/admin-auth.js").read_text(encoding="utf-8")
TEST_ADMIN_AUTH_JS = re.sub(r"window\.SKN_ADMIN_LOCK\s*=\s*\{[\s\S]*?\};", TEST_LOCK_JS, ADMIN_AUTH_SRC, count=1)


def route_isolated_admin_auth(context):
    context.route("**/js/admin-auth.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=TEST_ADMIN_AUTH_JS))


with sync_playwright() as p:
    try:
        browser = p.chromium.launch(channel="msedge")
    except Exception:
        browser = p.chromium.launch(channel="chrome")

    # ==========================================================
    # 1. STOREFRONT, REVALIDATION AT CHECKOUT, IMAGE CACHE, MOBILE
    # ==========================================================
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    prods_data = json.loads((ROOT / "data/products.json").read_text(encoding="utf-8"))
    stale_price_mode = {"active": False, "fail_network": False}

    def handle_products_json(route):
        if stale_price_mode["fail_network"]:
            route.abort("failed")
            return
        data = json.loads(json.dumps(prods_data))
        if stale_price_mode["active"]:
            data[0]["price"] = 180  # changed from 100 -> 180 while customer browsed
            data[0]["imgV"] = "999888"
        route.fulfill(status=200, content_type="application/json", body=json.dumps(data))

    page.route("**/data/products.json*", handle_products_json)
    page.goto(f"{BASE}/index.html", wait_until="networkidle")

    check("Storefront loads 49 products", page.locator(".product").count() > 0 and "49" in page.locator("#resultCount").inner_text())
    check("Desktop no horizontal overflow", page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))

    page.click("#langBtn")
    check("Language switches to Telugu", page.get_attribute("html", "lang") == "te")
    page.click("#langBtn")
    check("Language switches back to English", page.get_attribute("html", "lang") == "en")

    page.fill("#search", "sona")
    check("Search filters products", page.locator(".product").count() >= 1)
    page.fill("#search", "")

    # Add first product (rice-sona, ₹100)
    first_card = page.locator(".product").first
    first_card.locator("[data-open]").first.click()
    page.click("#detail [data-add]")
    page.click("#detail [data-close]")
    page.click("#cartBtn")

    page.check('input[name="delivery"][value="pickup"]')
    page.fill('input[name="name"]', "Ravi Kumar")
    page.fill('input[name="phone"]', "9876543210")
    page.evaluate("window.__waUrls = []; window.open = (u) => { window.__waUrls.push(u); return null; };")

    # Simulate catalog price update BEFORE checkout -> must intercept, update cart, notify, and NOT open WhatsApp
    stale_price_mode["active"] = True
    page.click('#orderForm button[type="submit"]')
    page.wait_for_timeout(300)
    wa_urls = [u for u in page.evaluate("window.__waUrls") if u]
    notice_txt = page.locator("#cartNotice").inner_text()
    check("Pre-checkout revalidation blocks WhatsApp when price changed", len(wa_urls) == 0)
    check("Pre-checkout revalidation notifies customer & updates cart", "100" in notice_txt and "180" in notice_txt and "review" in notice_txt.lower())
    check("Image cache busting (?v=999888) applied on storefront", "v=999888" in page.locator(".product img").first.get_attribute("src"))

    # Customer confirms by clicking Order on WhatsApp again -> now opens WhatsApp with updated price (180)
    time.sleep(1.3)
    page.click('#orderForm button[type="submit"]')
    page.wait_for_timeout(300)
    wa_urls = [u for u in page.evaluate("window.__waUrls") if u]
    check("Confirmed checkout opens WhatsApp with new price", len(wa_urls) == 1 and "180" in wa_urls[0])
    check("Cart NOT auto-cleared before user confirms", page.locator("#cartCount").inner_text() == "1")

    # Graceful revalidation failure during checkout (offline)
    stale_price_mode["fail_network"] = True
    time.sleep(1.3)
    page.click('#orderForm button[type="submit"]')
    page.wait_for_timeout(300)
    wa_urls = [u for u in page.evaluate("window.__waUrls") if u]
    check("Offline revalidation fails gracefully, warns customer, and marks WhatsApp prices subject to confirmation",
          len(wa_urls) == 2 and "Could not verify latest prices" in page.locator("#cartNotice").inner_text() and "subject%20to%20confirmation" in wa_urls[1])
    stale_price_mode["fail_network"] = False

    # Mobile overflow check
    page.set_viewport_size({"width": 375, "height": 812})
    page.click('#cart [data-close]')
    check("Mobile no horizontal overflow", page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
    first_card.locator("[data-size]").select_option("custom")
    first_card.locator("[data-custom]").fill("2kg-per-bag-" * 8)
    first_card.locator("[data-add]").click()
    for lang in ("en", "te"):
        if lang == "te":
            page.click("#langBtn")
        page.click("#miniCart")
        for width in (320, 375, 430):
            page.set_viewport_size({"width": width, "height": 812})
            check(f"Populated cart fits at {width}px in {lang}", page.locator(".drawer-body").evaluate(
                "body => body.scrollWidth <= body.clientWidth"
            ))
        custom_row = page.locator("#cartItems li").last
        custom_row.locator('[data-step="1"]').click()
        check(f"Mobile quantity control works in {lang}", custom_row.locator(".qty span").inner_text() == ("2" if lang == "en" else "3"))
        if lang == "te":
            custom_row.locator("[data-remove]").click()
            check("Mobile remove keeps the other item", page.locator("#cartItems li").count() == 1)
        page.click('#cart [data-close]')
    page.click("#miniCart")
    address = {
        "door": "4-12/B", "address": "Market Street", "landmark": "Library",
        "city": "Vijayawada", "mandal": "Vijayawada Urban", "district": "NTR",
        "state": "Andhra Pradesh", "pin": "520001"
    }
    for mode in ("home", "cargo"):
        page.check(f'input[name="delivery"][value="{mode}"]')
        page.fill('[name="door"]', "")
        page.click('#orderForm button[type="submit"]')
        check(f"{mode} requires a door number", page.locator('[name="door"]').get_attribute("aria-invalid") == "true")
        for field, value in address.items():
            page.fill(f'#addrFields [name="{field}"]', value)
        page.evaluate("window.__waUrls = []")
        page.click('#orderForm button[type="submit"]')
        page.wait_for_function("window.__waUrls.length === 1")
        message = parse_qs(urlparse(page.evaluate("window.__waUrls[0]")).query)["text"][0]
        check(f"{mode} sends complete address", all(value in message for value in address.values()))
    check("Zero JS page errors on storefront", len(errors) == 0, str(errors))
    ctx.close()

    # ==========================================================
    # 2. ADMIN: SAME-REVISION LOAD, SINGLE-FILE COMMIT, CONFLICT,
    #    RESTORED DRAFT REVISION, IMAGE CACHE, DEPLOYMENT REVISION
    # ==========================================================
    actx = browser.new_context(viewport={"width": 1280, "height": 800})
    apage = actx.new_page()
    aerrors = []
    apage.on("pageerror", lambda e: aerrors.append(str(e)))
    apage.on("dialog", lambda d: d.accept())

    shop_json = json.loads((ROOT / "data/shop.json").read_text(encoding="utf-8"))
    cats_json = json.loads((ROOT / "data/categories.json").read_text(encoding="utf-8"))
    faq_json = json.loads((ROOT / "data/faq.json").read_text(encoding="utf-8"))
    prods_json = json.loads((ROOT / "data/products.json").read_text(encoding="utf-8"))
    # Simulate GitHub having a newer price (155) than deployed Pages (100)
    gh_prods_json = json.loads(json.dumps(prods_json))
    gh_prods_json[0]["price"] = 155

    blobs = {
        "b_shop": b64_json(shop_json),
        "b_cats": b64_json(cats_json),
        "b_prods": b64_json(gh_prods_json),
        "b_faq": b64_json(faq_json)
    }
    gh_state = {
        "head_sha": "aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111",
        "build_commit": "0000000000000000000000000000000000000000",
        "build_status": "built"
    }
    gh_calls = []
    captured_trees = []

    def handle_gh(route):
        url = route.request.url
        method = route.request.method
        body = route.request.post_data_json if method in ("POST", "PATCH") else None
        gh_calls.append((method, url, body))

        if url.endswith("/repos/test/repo"):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"full_name": "test/repo", "default_branch": "main"}))
        elif "/git/ref/heads/main" in url and method == "GET":
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"object": {"sha": gh_state["head_sha"]}}))
        elif "/git/commits/" in url and method == "GET":
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"tree": {"sha": "tree_base"}}))
        elif "/git/trees/tree_base" in url and method == "GET":
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"tree": [
                {"path": "data/shop.json", "type": "blob", "sha": "b_shop"},
                {"path": "data/categories.json", "type": "blob", "sha": "b_cats"},
                {"path": "data/products.json", "type": "blob", "sha": "b_prods"},
                {"path": "data/faq.json", "type": "blob", "sha": "b_faq"}
            ]}))
        elif "/git/blobs/" in url and method == "GET":
            sha = url.split("/git/blobs/")[-1]
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"content": blobs[sha], "encoding": "base64"}))
        elif "/git/blobs" in url and method == "POST":
            route.fulfill(status=201, content_type="application/json", body=json.dumps({"sha": f"new_blob_{len(gh_calls)}"}))
        elif "/git/trees" in url and method == "POST":
            captured_trees.append(body.get("tree", []))
            route.fulfill(status=201, content_type="application/json", body=json.dumps({"sha": "new_tree_123"}))
        elif "/git/commits" in url and method == "POST":
            route.fulfill(status=201, content_type="application/json", body=json.dumps({"sha": "bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222"}))
        elif "/git/refs/heads/main" in url and method == "PATCH":
            gh_state["head_sha"] = body["sha"]
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"object": {"sha": body["sha"]}}))
        elif "/pages/builds/latest" in url:
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"commit": gh_state["build_commit"], "status": gh_state["build_status"]}))
        else:
            route.fulfill(status=404, content_type="application/json", body=json.dumps({"message": "Not found"}))

    apage.route("https://api.github.com/**", handle_gh)
    route_isolated_admin_auth(actx)
    apage.add_init_script("localStorage.setItem('skn-gh-admin', JSON.stringify({ repo: 'test/repo', branch: 'main', prefix: '' }));")

    apage.goto(f"{BASE}/admin.html", wait_until="networkidle")
    apage.fill("#admPassword", TEST_PASS)
    apage.click("#btnUnlock")
    apage.wait_for_selector("#admApp:not([hidden])", timeout=5000)
    apage.wait_for_function("document.querySelectorAll('#prodRows tr').length > 0", timeout=5000)
    apage.click('[data-tab="github"]')
    apage.fill('#ghForm [name="token"]', "ghp_test123")
    apage.click("#btnTestGh")
    apage.wait_for_function("document.querySelector('#statusBar')?.textContent?.includes('Connected to')", timeout=5000)
    apage.click('[data-tab="products"]')
    check("Admin loads data from GitHub revision (155, not stale deployed 100)", apage.locator('[data-price-idx="0"]').input_value() == "155")

    # Single price update -> modifies ONLY data/products.json in 1 commit
    apage.locator('[data-price-idx="0"]').fill("165")
    apage.locator('[data-price-idx="0"]').dispatch_event("change")
    apage.wait_for_timeout(350)

    # Reload with draft -> draft retains baseCommitSha = aaaa1111..., AND if repo advances to cccc3333..., publish is BLOCKED
    gh_state["head_sha"] = "cccc3333cccc3333cccc3333cccc3333cccc3333"
    apage.reload(wait_until="networkidle")
    check("Restored draft detects stale base revision against newer repo HEAD", "older repository revision" in apage.locator("#statusBar").inner_text())
    apage.click("#btnPublish")
    apage.wait_for_timeout(300)
    check("Restored stale draft cannot overwrite newer repo HEAD", "Publish conflict detected" in apage.locator("#statusBar").inner_text())

    # Discard stale draft -> reloads latest (155) at cccc3333...
    apage.click("#btnDiscard")
    gh_calls.clear()
    captured_trees.clear()

    # Now do a clean single price update on cccc3333...
    apage.locator('[data-price-idx="0"]').fill("170")
    apage.locator('[data-price-idx="0"]').dispatch_event("change")
    apage.click("#btnPublish")
    apage.wait_for_timeout(500)

    check("Single price update commits ONLY data/products.json",
          len(captured_trees) == 1 and len(captured_trees[0]) == 1 and captured_trees[0][0]["path"] == "data/products.json")

    # Pages build is still pointing to an EARLIER commit (0000...) -> must NOT claim deployment succeeded
    apage.wait_for_timeout(4300)
    check("Earlier Pages build does NOT confirm new commit deployment",
          "Website deployment successful" not in apage.locator("#statusBar").inner_text())

    # Now Pages build finishes for the exact new commit bbbb2222...
    gh_state["build_commit"] = "bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222"
    apage.wait_for_timeout(4300)
    check("Exact commit Pages build confirms deployment success",
          "Website deployment successful" in apage.locator("#statusBar").inner_text())

    # Replace existing image with same filename -> sets imgV for cache busting
    apage.locator('[data-edit="0"]').click()
    apage.set_input_files("#dlgPhotoFile", str(tmp_png))
    apage.wait_for_timeout(350)
    apage.click('#prodForm button[type="submit"]')
    captured_trees.clear()
    apage.click("#btnPublish")
    apage.wait_for_timeout(400)
    committed_paths = [e["path"] for e in captured_trees[0]] if captured_trees else []
    check("Replaced image commits data/products.json (with imgV) and image file",
          "data/products.json" in committed_paths and any(p.startswith("images/products/") for p in committed_paths))

    check("Zero JS page errors on admin", len(aerrors) == 0, str(aerrors))
    actx.close()

    # ==========================================================
    # 3. ADMIN LOADED FROM DEPLOYED SITE WITHOUT TOKEN -> LATE AUTH
    #    MUST NOT OVERWRITE NEWER GITHUB REPO DATA
    # ==========================================================
    lctx = browser.new_context(viewport={"width": 1280, "height": 800})
    lpage = lctx.new_page()
    lerrors = []
    lpage.on("pageerror", lambda e: lerrors.append(str(e)))
    lpage.route("https://api.github.com/**", handle_gh)
    route_isolated_admin_auth(lctx)
    lpage.goto(f"{BASE}/admin.html", wait_until="networkidle")
    lpage.fill("#admPassword", TEST_PASS)
    lpage.click("#btnUnlock")
    lpage.wait_for_selector("#admApp:not([hidden])", timeout=5000)
    lpage.wait_for_function("document.querySelectorAll('#prodRows tr').length > 0", timeout=5000)
    check("Admin without token loads deployed data (100)", lpage.locator('[data-price-idx="0"]').input_value() == "100")

    # Edit a price locally, then enter GitHub credentials and try to publish
    lpage.locator('[data-price-idx="1"]').fill("220")
    lpage.locator('[data-price-idx="1"]').dispatch_event("change")
    lpage.click('[data-tab="github"]')
    lpage.fill('#ghForm [name="repo"]', "test/repo")
    lpage.fill('#ghForm [name="branch"]', "main")
    lpage.fill('#ghForm [name="token"]', "ghp_test123")
    lpage.click('#ghForm button[type="submit"]')
    check("GitHub token is NOT persisted in localStorage",
          "token" not in (lpage.evaluate("localStorage.getItem('skn-gh-admin')") or "") and lpage.evaluate("sessionStorage.getItem('skn-gh-token')") == "ghp_test123")
    lpage.click("#btnPublish")
    lpage.wait_for_timeout(400)
    check("Late-configured admin with stale deployed data is blocked from overwriting newer repo",
          "Publish conflict detected" in lpage.locator("#statusBar").inner_text())
    check("Zero JS page errors on late-auth admin test", len(lerrors) == 0, str(lerrors))
    lctx.close()

    # ==========================================================
    # 4. FAILED INITIAL LOAD, LANG SWITCH DURING FAILURE,
    #    MANUAL RETRY, AND TRANSIENT JSON INCONSISTENCY
    # ==========================================================
    fctx = browser.new_context(viewport={"width": 1280, "height": 800})
    fpage = fctx.new_page()
    ferrors = []
    fpage.on("pageerror", lambda e: ferrors.append(str(e)))

    shop_fail = {"active": True}
    def handle_shop_fail(route):
        if shop_fail["active"]:
            route.abort("failed")
        else:
            route.continue_()

    fpage.route("**/data/shop.json*", handle_shop_fail)
    fpage.goto(f"{BASE}/index.html", wait_until="networkidle")
    fpage.wait_for_selector("#loadError:not([hidden])", timeout=5000)
    check("Failed initial load shows error banner", not fpage.locator("#loadError").is_hidden())
    check("Zero JS errors on failed initial load", len(ferrors) == 0, str(ferrors))

    # Language switching during failed initialization must not throw
    fpage.click("#langBtn")
    check("Language switches to Telugu during load error without JS error",
          fpage.get_attribute("html", "lang") == "te" and "లోడ్ కాలేదు" in fpage.locator("#loadError").inner_text() and len(ferrors) == 0)
    fpage.click("#langBtn")
    check("Language switches back to English during load error",
          fpage.get_attribute("html", "lang") == "en" and len(ferrors) == 0)

    # Manual retry recovers cleanly
    shop_fail["active"] = False
    fpage.click("#retryLoad")
    fpage.wait_for_selector(".product", timeout=5000)
    check("Manual retry loads catalog and hides error",
          fpage.locator("#loadError").is_hidden() and "49" in fpage.locator("#resultCount").inner_text() and len(ferrors) == 0)
    fctx.close()

    # Transient JSON inconsistency on attempt 1 -> bounded auto-retry recovers on attempt 2
    tctx = browser.new_context(viewport={"width": 1280, "height": 800})
    tpage = tctx.new_page()
    terrors = []
    tpage.on("pageerror", lambda e: terrors.append(str(e)))
    prod_calls = {"n": 0}
    def handle_transient_prods(route):
        prod_calls["n"] += 1
        data = json.loads(json.dumps(prods_data))
        if prod_calls["n"] == 1:
            data[0]["cat"] = "nonexistent-transition-cat"
        route.fulfill(status=200, content_type="application/json", body=json.dumps(data))

    tpage.route("**/data/products.json*", handle_transient_prods)
    tpage.goto(f"{BASE}/index.html", wait_until="networkidle")
    tpage.wait_for_selector(".product", timeout=5000)
    check("Transient JSON inconsistency recovered automatically via bounded retry",
          prod_calls["n"] >= 2 and "49" in tpage.locator("#resultCount").inner_text() and len(terrors) == 0)
    tctx.close()

    # ==========================================================
    # 5. ADMIN PASSWORD LOCK, COOLDOWN, SESSION, EXPIRY & LOGOUT
    # ==========================================================
    actx5 = browser.new_context(viewport={"width": 1280, "height": 800})
    route_isolated_admin_auth(actx5)
    apage5 = actx5.new_page()
    aerrors5 = []
    pre_login_fetches = []
    apage5.on("pageerror", lambda e: aerrors5.append(str(e)))
    apage5.on("request", lambda r: pre_login_fetches.append(r.url) if ("/data/" in r.url or "api.github.com" in r.url) else None)

    apage5.goto(f"{BASE}/admin.html", wait_until="networkidle")
    check("Dashboard hidden before login", apage5.locator("#admApp").is_hidden() and not apage5.locator("#admLock").is_hidden())
    check("Admin does not fetch data or GitHub before login", len(pre_login_fetches) == 0, str(pre_login_fetches))

    # Show/hide password toggle
    apage5.click("#btnTogglePass")
    check("Show password toggle reveals text", apage5.get_attribute("#admPassword", "type") == "text")
    apage5.click("#btnTogglePass")
    check("Hide password toggle masks text", apage5.get_attribute("#admPassword", "type") == "password")

    # Incorrect passwords + temporary cooldown after 10th attempt (MAX_FREE_ATTEMPTS = 10)
    for attempt in range(10):
        apage5.fill("#admPassword", f"wrong-pass-{attempt}")
        apage5.click("#btnUnlock")
        apage5.wait_for_function(f"JSON.parse(sessionStorage.getItem('skn-admin-attempts') || '{{}}').count === {attempt + 1}", timeout=3000)
    apage5.wait_for_timeout(150)
    att_raw = apage5.evaluate("sessionStorage.getItem('skn-admin-attempts')")
    check("Repeated incorrect attempts trigger temporary cooldown",
          apage5.locator("#btnUnlock").is_disabled() and "wait" in apage5.locator("#authError").inner_text().lower(),
          f"disabled={apage5.locator('#btnUnlock').is_disabled()}, err={apage5.locator('#authError').inner_text()!r}, att={att_raw}")

    # Clear cooldown in sessionStorage for test speed and login with correct password
    apage5.evaluate("sessionStorage.removeItem('skn-admin-attempts')")
    apage5.reload(wait_until="networkidle")
    apage5.fill("#admPassword", TEST_PASS)
    apage5.click("#btnUnlock")
    apage5.wait_for_selector("#admApp:not([hidden])", timeout=5000)
    apage5.wait_for_function("document.querySelectorAll('#prodRows tr').length > 0", timeout=5000)
    check("Correct password unlocks dashboard and initializes 49 products",
          not apage5.locator("#admApp").is_hidden() and apage5.locator("#prodCount").inner_text() == "49")

    # Store a session GitHub token to verify expiry & logout clear it
    apage5.evaluate("sessionStorage.setItem('skn-gh-token', 'ghp_sensitive_session')")

    # Refresh preserves unlocked session
    apage5.reload(wait_until="networkidle")
    apage5.wait_for_selector("#admApp:not([hidden])", timeout=5000)
    check("Refresh preserves unlocked session in sessionStorage", not apage5.locator("#admApp").is_hidden())

    # 30-minute inactivity timeout locks dashboard and clears sensitive state & token
    apage5.evaluate("""() => {
      const s = JSON.parse(sessionStorage.getItem('skn-admin-session'));
      s.lastActivity = Date.now() - (31 * 60 * 1000);
      sessionStorage.setItem('skn-admin-session', JSON.stringify(s));
    }""")
    apage5.reload(wait_until="networkidle")
    check("30-minute inactivity timeout locks dashboard and clears GitHub token",
          apage5.locator("#admApp").is_hidden()
          and "expired" in apage5.locator("#authError").inner_text().lower()
          and apage5.evaluate("sessionStorage.getItem('skn-gh-token') === null")
          and apage5.locator("#prodRows tr").count() == 0)

    # Re-login, set token, and test Logout button
    apage5.fill("#admPassword", TEST_PASS)
    apage5.click("#btnUnlock")
    apage5.wait_for_selector("#admApp:not([hidden])", timeout=5000)
    apage5.evaluate("sessionStorage.setItem('skn-gh-token', 'ghp_sensitive_session')")
    apage5.click("#btnLogout")
    check("Logout locks dashboard, clears sessionStorage and GitHub token",
          apage5.locator("#admApp").is_hidden()
          and apage5.evaluate("sessionStorage.getItem('skn-admin-session') === null")
          and apage5.evaluate("sessionStorage.getItem('skn-gh-token') === null")
          and apage5.locator("#prodRows tr").count() == 0)
    check("Zero JS page errors in admin lock tests", len(aerrors5) == 0, str(aerrors5))
    actx5.close()
    browser.close()

httpd.shutdown()
if tmp_png.exists():
    tmp_png.unlink()

for name, ok, detail in results:
    print(f"[{'PASS' if ok else 'FAIL'}] {name}")
print(f"Total passed: {len(results)}/{len(results)}")
