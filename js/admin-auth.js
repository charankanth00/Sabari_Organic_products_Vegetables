/*
 * Lightweight client-side privacy lock for admin.html.
 * NOTE: This is a bypassable client-side privacy lock, NOT server-side authentication or authorization.
 * Generate your own private hash using tools/hash-password.html and replace SKN_ADMIN_LOCK below.
 */
window.SKN_ADMIN_LOCK = {
  "salt": "04d02aad3756bd0a653784e6d5685bcd",
  "iterations": 100000,
  "hash": "1b37592d3b00d19861a3fc3c6104d8cc7a76fa7de7b4857b97b32f5421b80635"
};

(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const SESSION_KEY = "skn-admin-session";
  const ATTEMPT_KEY = "skn-admin-attempts";
  const INACTIVITY_MS = 30 * 60 * 1000; // 30 minutes
  const MAX_FREE_ATTEMPTS = 10;

  let isUnlocked = false;
  let cooldownTimer = null;
  let activityTimer = null;
  let lastTouch = 0;

  const hexToBytes = hex => {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return out;
  };
  const bytesToHex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");

  function constantTimeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  async function derivePbkdf2Hex(password, saltHex, iterations) {
    if (!window.crypto?.subtle) {
      throw new Error("Web Crypto API requires HTTPS or localhost.");
    }
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: hexToBytes(saltHex), iterations, hash: "SHA-256" },
      key,
      256
    );
    return bytesToHex(bits);
  }

  function getLockConfig() {
    return window.SKN_ADMIN_LOCK || {};
  }

  function getSession() {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
      const lock = getLockConfig();
      if (!s || s.unlocked !== true || typeof s.lastActivity !== "number") return null;
      if (s.hashPrefix !== String(lock.hash || "").slice(0, 12)) return null;
      return s;
    } catch {
      return null;
    }
  }

  function saveSession() {
    const lock = getLockConfig();
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        unlocked: true,
        lastActivity: Date.now(),
        hashPrefix: String(lock.hash || "").slice(0, 12)
      }));
    } catch { /* ignore */ }
  }

  function clearSession() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
  }

  function getAttempts() {
    try {
      const a = JSON.parse(sessionStorage.getItem(ATTEMPT_KEY) || "null");
      return a && typeof a.count === "number" ? a : { count: 0, lockedUntil: 0 };
    } catch {
      return { count: 0, lockedUntil: 0 };
    }
  }

  function saveAttempts(a) {
    try { sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(a)); } catch { /* ignore */ }
  }

  function clearAttempts() {
    try { sessionStorage.removeItem(ATTEMPT_KEY); } catch { /* ignore */ }
  }

  function setAuthError(msg) {
    const el = $("#authError");
    if (!el) return;
    el.textContent = msg || "";
    el.hidden = !msg;
  }

  function updateCooldownUI() {
    clearInterval(cooldownTimer);
    const btn = $("#btnUnlock");
    const att = getAttempts();
    if (!att.lockedUntil || att.lockedUntil <= Date.now()) {
      if (btn) btn.disabled = false;
      return;
    }
    const tick = () => {
      const rem = Math.ceil((att.lockedUntil - Date.now()) / 1000);
      if (rem <= 0) {
        clearInterval(cooldownTimer);
        if (btn) btn.disabled = false;
        setAuthError("");
        return false;
      }
      if (btn) btn.disabled = true;
      setAuthError(`Too many incorrect attempts. Please wait ${rem}s before trying again.`);
      return true;
    };
    if (tick()) cooldownTimer = setInterval(tick, 1000);
  }

  function showDashboard() {
    isUnlocked = true;
    $("#admLock").hidden = true;
    $("#admApp").hidden = false;
    setAuthError("");
    if (typeof window.SKNAdminInit === "function") {
      window.SKNAdminInit();
    }
    startInactivityMonitor();
  }

  function lockDashboard(reason = "") {
    isUnlocked = false;
    clearInterval(activityTimer);
    clearSession();
    if (typeof window.SKNAdminClearSensitive === "function") {
      window.SKNAdminClearSensitive();
    }
    $("#admApp").hidden = true;
    $("#admLock").hidden = false;
    const input = $("#admPassword");
    if (input) {
      input.value = "";
      input.type = "password";
    }
    const toggle = $("#btnTogglePass");
    if (toggle) {
      toggle.setAttribute("aria-pressed", "false");
      toggle.textContent = "Show";
    }
    setAuthError(reason);
    updateCooldownUI();
  }

  function checkInactivity() {
    if (!isUnlocked) return;
    const s = getSession();
    if (!s || Date.now() - s.lastActivity > INACTIVITY_MS) {
      lockDashboard("Session expired after 30 minutes of inactivity. Please unlock again.");
    }
  }

  function touchActivity() {
    if (!isUnlocked) return;
    const now = Date.now();
    if (now - lastTouch < 5000) return;
    lastTouch = now;
    const s = getSession();
    if (!s || now - s.lastActivity > INACTIVITY_MS) {
      lockDashboard("Session expired after 30 minutes of inactivity. Please unlock again.");
      return;
    }
    saveSession();
  }

  function startInactivityMonitor() {
    clearInterval(activityTimer);
    activityTimer = setInterval(checkInactivity, 15000);
  }

  ["pointerdown", "keydown", "input", "click", "scroll"].forEach(evt => {
    document.addEventListener(evt, touchActivity, { passive: true });
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkInactivity();
  });
  window.addEventListener("focus", checkInactivity);

  $("#btnTogglePass")?.addEventListener("click", () => {
    const input = $("#admPassword");
    const btn = $("#btnTogglePass");
    if (!input || !btn) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.setAttribute("aria-pressed", String(show));
    btn.textContent = show ? "Hide" : "Show";
  });

  $("#btnLogout")?.addEventListener("click", () => {
    lockDashboard("Logged out.");
  });

  $("#lockForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const att = getAttempts();
    if (att.lockedUntil > Date.now()) {
      updateCooldownUI();
      return;
    }

    const input = $("#admPassword");
    const pw = input?.value || "";
    if (!pw) {
      setAuthError("Please enter the admin password.");
      input?.focus();
      return;
    }

    const lock = getLockConfig();
    if (!lock.salt || !lock.hash || !lock.iterations) {
      setAuthError("Admin password lock is not configured.");
      return;
    }

    const btn = $("#btnUnlock");
    if (btn) btn.disabled = true;
    try {
      const derived = await derivePbkdf2Hex(pw, lock.salt, lock.iterations);
      if (constantTimeEqual(derived, String(lock.hash).toLowerCase())) {
        clearAttempts();
        saveSession();
        if (input) input.value = "";
        showDashboard();
      } else {
        const nextCount = att.count + 1;
        let lockedUntil = 0;
        if (nextCount >= MAX_FREE_ATTEMPTS) {
          const delaySec = Math.min(60, 15 * Math.pow(2, nextCount - MAX_FREE_ATTEMPTS));
          lockedUntil = Date.now() + delaySec * 1000;
        }
        saveAttempts({ count: nextCount, lockedUntil });
        if (lockedUntil) {
          updateCooldownUI();
        } else {
          setAuthError("Incorrect password. Please try again.");
        }
        if (input) {
          input.select();
          input.focus();
        }
      }
    } catch (err) {
      setAuthError(err.message || "Could not verify password.");
    } finally {
      if (getAttempts().lockedUntil <= Date.now() && btn) btn.disabled = false;
    }
  });

  // Initial check on page load
  const existing = getSession();
  if (existing && Date.now() - existing.lastActivity <= INACTIVITY_MS) {
    saveSession();
    showDashboard();
  } else {
    if (existing) lockDashboard("Session expired after 30 minutes of inactivity. Please unlock again.");
    else lockDashboard("");
  }
})();
