/* =========================================================
   하루연금 · 비밀번호 잠금 (v2 · 고정 비밀번호)
   · 본문(#app)은 비밀번호를 넣기 전까지 열리지 않습니다.
   · 비밀번호·본인확인 값은 코드에 SHA-256 해시로만 두고, 평문 개인정보는 두지 않습니다.
   · [비밀번호 찾기] → 생년월일 6자리 + 휴대폰 뒷자리 4자리 해시 대조 → 1회 잠금 해제 + 비밀번호 안내
   ========================================================= */
(function () {
  "use strict";

  var CFG = {
    title: "🔒 비밀번호를 입력하세요",
    sub: "하루연금 · R 님 전용 장부예요. 비밀번호를 입력하면 열려요.",
    salt: "haru-pension-lock-2",
    pw: { sha256: "sha256:7076a94fea32a7f739e87d71beb6ccbdb048fb56ac6599d8f3a2ecd74c380db8", fb: "fallback:44acdc7e69c965be" },
    bd: { sha256: "sha256:ab530094d70a4afe1c13898babd75cba17f8c25660674c99eeab0bd588b8239c", fb: "fallback:b6a38359b5fcae69" },
    ph: { sha256: "sha256:73392d60fa70419cae049a44166d1ac6bea7faf76b949e934c0361ab7b61dbc5", fb: "fallback:f5015790077e7e66" },
    password: "1112",
    keys: {
      session: "haru-lock-session-v2",
      keep: "haru-lock-keep-v2",
      fail: "haru-lock-fail-v2"
    },
    legacy: ["haru-lock-v1", "haru-lock-keep-v1", "haru-lock-session-v1"]
  };

  var $ = function (s) { return document.querySelector(s); };

  /* ── 저장소 ─────────────────────────────────────── */
  function read(store, key) {
    try { var raw = store.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function write(store, key, value) {
    try { store.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  function drop(store, key) { try { store.removeItem(key); } catch (e) { /* ignore */ } }

  /* ── 해시 ───────────────────────────────────────── */
  function hex(bytes) {
    return Array.from(bytes).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }
  // file:// 이나 비보안 컨텍스트(crypto.subtle 없음)에서 쓰는 대체 해시
  function fallbackHash(str) {
    var h1 = 0x811c9dc5;
    var h2 = (0x01000193 ^ str.length) >>> 0;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ (c + 31), 2246822519) >>> 0;
    }
    return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
  }
  function hashValue(value, tag) {
    var input = CFG.salt + ":" + (tag ? tag + ":" : "") + value;
    if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) {
      return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(input))
        .then(function (buf) { return "sha256:" + hex(new Uint8Array(buf)); })
        .catch(function () { return "fallback:" + fallbackHash(input); });
    }
    return Promise.resolve("fallback:" + fallbackHash(input));
  }
  function check(value, tag, pair) {
    return hashValue(value, tag).then(function (h) { return h === pair.sha256 || h === pair.fb; });
  }

  /* ── 시도 제한 (무차별 대입 늦추기) ──────────────── */
  var LIMITS = [0, 0, 0, 0, 0, 60, 120, 300, 600, 900];
  function failRec() {
    var r = read(localStorage, CFG.keys.fail);
    return r && typeof r.n === "number" ? r : { n: 0, until: 0 };
  }
  function waitSeconds() {
    var r = failRec();
    if (!r.until) return 0;
    var left = Math.ceil((r.until - Date.now()) / 1000);
    return left > 0 ? left : 0;
  }
  function bumpFail() {
    var r = failRec();
    r.n += 1;
    var wait = LIMITS[Math.min(r.n, LIMITS.length - 1)] || 0;
    if (wait) r.until = Date.now() + wait * 1000;
    write(localStorage, CFG.keys.fail, r);
    return wait;
  }
  function clearFail() { drop(localStorage, CFG.keys.fail); }

  /* ── 잠금 상태 ──────────────────────────────────── */
  function isUnlocked() {
    var s = read(sessionStorage, CFG.keys.session);
    if (s && s.v === 2) return true;
    var k = read(localStorage, CFG.keys.keep);
    if (k && k.v === 2) {
      write(sessionStorage, CFG.keys.session, { v: 2, t: Date.now() });
      return true;
    }
    return false;
  }
  function saveUnlock(keep) {
    write(sessionStorage, CFG.keys.session, { v: 2, t: Date.now() });
    if (keep) write(localStorage, CFG.keys.keep, { v: 2, t: Date.now() });
    else drop(localStorage, CFG.keys.keep);
  }
  function clearUnlock() {
    drop(sessionStorage, CFG.keys.session);
    drop(localStorage, CFG.keys.keep);
  }
  function clearLegacy() {
    CFG.legacy.forEach(function (k) {
      drop(localStorage, k);
      drop(sessionStorage, k);
    });
  }

  /* ── 화면 ───────────────────────────────────────── */
  var app = null;
  var overlayFromSettings = false;

  function showLock() {
    overlayFromSettings = false;
    if (app) app.hidden = true;
    var box = $("#lockScreen");
    if (box) box.hidden = false;
    document.body.style.overflow = "hidden";
    var title = $("#lockTitle");
    if (title) title.textContent = CFG.title;
    var sub = $("#lockSub");
    if (sub) sub.textContent = CFG.sub;
    var form = $("#lockForm");
    if (form) form.hidden = false;
    var rec = $("#recoverForm");
    if (rec) rec.hidden = true;
    var res = $("#recoverResult");
    if (res) res.hidden = true;
    var err = $("#lockError");
    if (err) { err.hidden = true; err.textContent = ""; }
    var recErr = $("#recError");
    if (recErr) { recErr.hidden = true; recErr.textContent = ""; }
    var pw = $("#pwInput");
    if (pw) { pw.value = ""; pw.setAttribute("autocomplete", "current-password"); }
    var rbd = $("#recBd");
    if (rbd) rbd.value = "";
    var rph = $("#recPh");
    if (rph) rph.value = "";
    var keepBox = $("#keepSession");
    if (keepBox) keepBox.checked = false;
    setTimeout(function () { if (pw) pw.focus({ preventScroll: true }); }, 120);
  }

  function openApp() {
    document.body.style.overflow = "";
    var box = $("#lockScreen");
    if (box) box.hidden = true;
    if (app) app.hidden = false;
    document.dispatchEvent(new CustomEvent("lock:opened"));
  }

  function lockError(msg) {
    var box = $("#lockError");
    if (!box) return;
    box.textContent = msg;
    box.hidden = false;
  }
  function recError(msg) {
    var box = $("#recError");
    if (!box) return;
    box.textContent = msg;
    box.hidden = false;
  }

  // 설정 화면에서 "비밀번호 찾기" → 잠금 오버레이 위에 분실 인증만 띄웁니다(세션은 유지)
  function openRecoverOnly() {
    overlayFromSettings = true;
    var box = $("#lockScreen");
    if (box) box.hidden = false;
    document.body.style.overflow = "hidden";
    closeMenu();
    showRecover();
  }

  function closeOverlay() {
    overlayFromSettings = false;
    var box = $("#lockScreen");
    if (box) box.hidden = true;
    document.body.style.overflow = "";
    if (app) app.hidden = false;
  }

  function showRecover() {
    var form = $("#lockForm");
    if (form) form.hidden = true;
    var rec = $("#recoverForm");
    if (rec) rec.hidden = false;
    var res = $("#recoverResult");
    if (res) res.hidden = true;
    var err = $("#recError");
    if (err) { err.hidden = true; err.textContent = ""; }
    var bd = $("#recBd");
    if (bd) { bd.value = ""; setTimeout(function () { bd.focus({ preventScroll: true }); }, 80); }
    var ph = $("#recPh");
    if (ph) ph.value = "";
  }

  function showPassword() {
    var rec = $("#recoverForm");
    if (rec) rec.hidden = true;
    var res = $("#recoverResult");
    if (!res) return;
    res.hidden = false;
    var slot = $("#recoverPw");
    if (slot) slot.textContent = CFG.password;
  }

  /* ── 제출 ───────────────────────────────────────── */
  function submitPassword(e) {
    e.preventDefault();
    var pw = $("#pwInput");
    var value = pw ? pw.value : "";
    var keep = $("#keepSession") ? $("#keepSession").checked : false;
    if (!value) return lockError("비밀번호를 입력해 주세요.");
    var wait = waitSeconds();
    if (wait) return lockError("너무 여러 번 틀렸어요. " + wait + "초 뒤에 다시 시도해 주세요.");
    check(value, "", CFG.pw).then(function (ok) {
      if (!ok) {
        if (pw) { pw.value = ""; pw.focus(); }
        var sec = bumpFail();
        lockError("비밀번호가 맞지 않아요." + (sec ? " " + sec + "초 뒤에 다시 시도해 주세요." : " 다시 입력해 주세요."));
        return;
      }
      clearFail();
      saveUnlock(keep);
      openApp();
    });
  }

  function submitRecover(e) {
    e.preventDefault();
    var bd = ($("#recBd") || {}).value || "";
    var ph = ($("#recPh") || {}).value || "";
    var digits = function (s) { return String(s).replace(/[^0-9]/g, ""); };
    if (digits(bd).length !== 6) return recError("생년월일 6자리를 숫자로 입력해 주세요. (예: 801216)");
    if (digits(ph).length !== 4) return recError("휴대폰 번호 뒷자리 4자리를 입력해 주세요.");
    var wait = waitSeconds();
    if (wait) return recError("너무 여러 번 틀렸어요. " + wait + "초 뒤에 다시 시도해 주세요.");
    Promise.all([check(digits(bd), "bd", CFG.bd), check(digits(ph), "ph", CFG.ph)]).then(function (r) {
      if (!r[0] || !r[1]) {
        var sec = bumpFail();
        recError("입력하신 정보로는 확인되지 않아요." + (sec ? " " + sec + "초 뒤에 다시 시도해 주세요." : " 다시 확인해 주세요."));
        return;
      }
      clearFail();
      saveUnlock(true);
      showPassword();
    });
  }

  function closeMenu() {
    var menu = $("#lockMenu");
    if (menu) menu.classList.remove("on");
  }

  function wire() {
    var form = $("#lockForm");
    if (form) form.addEventListener("submit", submitPassword);

    var menu = $("#lockMenu");
    var menuBtn = $("#lockMenuBtn");
    if (menu && menuBtn) {
      menuBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        menu.classList.toggle("on");
      });
      document.addEventListener("click", closeMenu);
    }

    var forgot = $("#forgotBtn");
    if (forgot) forgot.addEventListener("click", showRecover);

    var recForm = $("#recoverForm");
    if (recForm) recForm.addEventListener("submit", submitRecover);

    var back = $("#recBack");
    if (back) back.addEventListener("click", function () {
      if (overlayFromSettings) closeOverlay();
      else showLock();
    });

    var open = $("#recoverOpen");
    if (open) open.addEventListener("click", function () { overlayFromSettings = false; openApp(); });

    var manage = $("#lock-now");
    if (manage) manage.addEventListener("click", function () { closeMenu(); lock(); });

    var rec = $("#lock-recover");
    if (rec) rec.addEventListener("click", function () { openRecoverOnly(); });
  }

  function lock() {
    clearUnlock();
    showLock();
  }

  /* ── 시작 ───────────────────────────────────────── */
  function boot() {
    app = $("#app");
    clearLegacy();
    wire();
    if (isUnlocked()) openApp();
    else showLock();
  }

  window.PickleLock = {
    lock: lock,
    isUnlocked: isUnlocked,
    showRecover: showRecover,
    password: function () { return CFG.password; }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
