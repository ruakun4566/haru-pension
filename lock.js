/* =========================================================
   하루연금 · 비밀번호 잠금
   · 처음 방문에 비밀번호를 정하면 이 기기에만 SHA-256(솔트) 해시로 저장
   · '이 브라우저에서는 다시 묻지 않기' · 비밀번호 변경 · 지금 잠그기 · 초기화
   ========================================================= */
(function () {
  "use strict";

  var LOCK_KEY = "haru-lock-v1";        // {v,salt,hash,updatedAt}
  var KEEP_KEY = "haru-lock-keep-v1";   // 이 브라우저 자동 잠금 해제
  var SESSION_KEY = "haru-lock-session-v1"; // 이 탭 세션

  var $ = function (s) { return document.querySelector(s); };
  var app = null;
  var rec = null;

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
  function randomSalt() {
    try {
      if (window.crypto && window.crypto.getRandomValues) {
        var a = new Uint8Array(16);
        window.crypto.getRandomValues(a);
        return hex(a);
      }
    } catch (e) { /* ignore */ }
    var s = "";
    for (var i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
    return s;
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
  function hashPassword(password, salt) {
    var input = salt + ":" + password;
    if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) {
      return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(input))
        .then(function (buf) { return "sha256:" + hex(new Uint8Array(buf)); })
        .catch(function () { return "fallback:" + fallbackHash(input); });
    }
    return Promise.resolve("fallback:" + fallbackHash(input));
  }
  function verifyPassword(password, r) {
    if (!r || !r.salt || !r.hash) return Promise.resolve(false);
    return hashPassword(password, r.salt).then(function (h) { return h === r.hash; });
  }

  /* ── 잠금 상태 ──────────────────────────────────── */
  function loadLock() {
    var r = read(localStorage, LOCK_KEY);
    return r && r.hash && r.salt ? r : null;
  }
  function saveLock(next) { return write(localStorage, LOCK_KEY, next); }
  function clearLock() { drop(localStorage, LOCK_KEY); clearUnlock(); }

  function saveUnlock(r, keep) {
    var marker = { h: r.hash, t: Date.now() };
    write(sessionStorage, SESSION_KEY, marker);
    if (keep) write(localStorage, KEEP_KEY, marker);
    else drop(localStorage, KEEP_KEY);
  }
  function clearUnlock() {
    drop(sessionStorage, SESSION_KEY);
    drop(localStorage, KEEP_KEY);
  }
  function isUnlocked(r) {
    if (!r) return false;
    var s = read(sessionStorage, SESSION_KEY);
    if (s && s.h === r.hash) return true;
    var k = read(localStorage, KEEP_KEY);
    if (k && k.h === r.hash) {
      write(sessionStorage, SESSION_KEY, { h: r.hash, t: Date.now() });
      return true;
    }
    return false;
  }

  /* ── 화면 모드 ──────────────────────────────────── */
  function setMode(mode) {
    var setup = mode === "setup";
    var change = mode === "change";
    $("#lockTitle").textContent = setup
      ? "🔒 비공개 장부 · 비밀번호 설정"
      : change ? "🔒 비밀번호 변경" : "🔒 비밀번호를 입력하세요";
    $("#lockSub").textContent = setup
      ? "R 님만 보는 장부예요. 처음 한 번, 쓸 비밀번호를 정해 주세요."
      : change ? "지금 쓰는 비밀번호를 확인한 뒤 새 비밀번호로 바꿔요."
      : "R 님 전용 하루연금이에요. 설정한 비밀번호를 입력해 주세요.";
    $("#curWrap").hidden = !change;
    $("#pwWrap").hidden = false;
    $("#pwConfirmWrap").hidden = !(setup || change);
    $("#keepWrap").hidden = change;
    $("#lockSubmit").textContent = setup ? "설정하고 열기" : change ? "변경 저장" : "열기";
    $("#forgotBtn").hidden = setup || change;
    $("#forgotHelp").hidden = true;
    $("#lockError").hidden = true;
    $("#pwInput").value = "";
    $("#pwConfirm").value = "";
    $("#curPw").value = "";
    $("#pwInput").placeholder = setup || change ? "4자 이상" : "비밀번호";
    $("#pwInput").setAttribute("autocomplete", setup || change ? "new-password" : "current-password");
    $("#lockScreen").dataset.mode = mode;
    setTimeout(function () {
      var first = change ? $("#curPw") : $("#pwInput");
      if (first) first.focus({ preventScroll: true });
    }, 120);
  }

  function showLock(mode) {
    if (app) app.hidden = true;
    var box = $("#lockScreen");
    box.hidden = false;
    document.body.style.overflow = "hidden";
    var set = $("#settings");
    if (set) set.classList.remove("on");
    setMode(mode);
  }

  function openApp() {
    document.body.style.overflow = "";
    $("#lockScreen").hidden = true;
    if (app) app.hidden = false;
    rec = loadLock();
  }

  function lockError(msg) {
    var box = $("#lockError");
    box.textContent = msg;
    box.hidden = false;
  }

  /* ── 제출 ───────────────────────────────────────── */
  function handleSubmit(e) {
    e.preventDefault();
    var mode = $("#lockScreen").dataset.mode || "unlock";
    var pw = $("#pwInput").value;
    var pw2 = $("#pwConfirm").value;
    var cur = $("#curPw").value;
    var keep = $("#keepSession").checked;

    if (mode === "change" && !cur) {
      return lockError("지금 쓰는 비밀번호를 입력해 주세요.");
    }
    if (!pw) return lockError("비밀번호를 입력해 주세요.");
    if (pw.length < 4) return lockError("비밀번호는 4자 이상으로 정해 주세요.");
    if ((mode === "setup" || mode === "change") && pw !== pw2) {
      return lockError("두 입력이 서로 달라요. 같은 비밀번호를 한 번 더 입력해 주세요.");
    }

    if (mode === "setup") {
      var salt = randomSalt();
      hashPassword(pw, salt).then(function (hash) {
        var next = { v: 1, salt: salt, hash: hash, updatedAt: new Date().toISOString() };
        if (!saveLock(next)) {
          return lockError("이 브라우저에 비밀번호를 저장할 수 없어요. 사이트 저장 공간을 허용한 뒤 다시 시도해 주세요.");
        }
        rec = next;
        saveUnlock(next, keep);
        openApp();
      });
      return;
    }

    if (mode === "change") {
      verifyPassword(cur, rec).then(function (ok) {
        if (!ok) {
          $("#curPw").value = "";
          lockError("지금 쓰는 비밀번호가 맞지 않아요.");
          $("#curPw").focus();
          return;
        }
        var salt = randomSalt();
        return hashPassword(pw, salt).then(function (hash) {
          var next = { v: 1, salt: salt, hash: hash, updatedAt: new Date().toISOString() };
          if (!saveLock(next)) return lockError("비밀번호를 저장할 수 없어요. 다시 시도해 주세요.");
          rec = next;
          saveUnlock(next, true);
          openApp();
        });
      });
      return;
    }

    verifyPassword(pw, rec).then(function (ok) {
      if (!ok) {
        $("#pwInput").value = "";
        lockError("비밀번호가 맞지 않아요. 다시 입력해 주세요.");
        $("#pwInput").focus();
        return;
      }
      saveUnlock(rec, keep);
      openApp();
    });
  }

  /* ── 비밀번호 관리(설정 화면) ───────────────────── */
  function wireManagement() {
    var now = $("#lock-now");
    if (now) now.addEventListener("click", function () { showLock("unlock"); });

    var change = $("#lock-change");
    if (change) change.addEventListener("click", function () { showLock("change"); });

    var reset = $("#lock-reset");
    if (reset) reset.addEventListener("click", function () {
      var pw = window.prompt("비밀번호를 지우고 처음 설정 화면으로 돌아갑니다.\n지금 쓰는 비밀번호를 입력해 주세요.");
      if (pw === null) return;
      verifyPassword(pw, rec).then(function (ok) {
        if (!ok) { window.alert("비밀번호가 맞지 않아요."); return; }
        clearLock();
        showLock("setup");
      });
    });
  }

  /* ── 시작 ───────────────────────────────────────── */
  function boot() {
    app = $("#app");
    $("#lockForm").addEventListener("submit", handleSubmit);

    var forgot = $("#forgotBtn");
    forgot.addEventListener("click", function () {
      var help = $("#forgotHelp");
      help.hidden = !help.hidden;
    });

    wireManagement();

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && $("#lockScreen").dataset.mode === "change") openApp();
    });

    rec = loadLock();
    if (!rec) { showLock("setup"); return; }
    if (isUnlocked(rec)) { openApp(); }
    else { showLock("unlock"); }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
