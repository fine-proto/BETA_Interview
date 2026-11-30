/* 비밀번호 화면: data/site.enc.json 을 비밀번호로 복호화한 뒤 앱을 시작합니다. (tools/crypt.js 로 생성) */
(function () {
  "use strict";
  var V = (document.currentScript && document.currentScript.src.split("?v=")[1]) || "";
  var form = document.getElementById("gateForm"), input = document.getElementById("gatePw"),
      err = document.getElementById("gateErr"), btn = document.getElementById("gateBtn");

  function b64(s) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function loadScript(src) {
    return new Promise(function (ok, no) { var s = document.createElement("script"); s.src = src + (V ? "?v=" + V : ""); s.onload = ok; s.onerror = no; document.body.appendChild(s); });
  }
  var boxP = null;
  function getBox() {
    if (!boxP) boxP = fetch("data/site.enc.json" + (V ? "?v=" + V : ""), { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error("load"); return r.json(); });
    return boxP;
  }
  function decrypt(pw) {
    return getBox().then(function (box) {
      var enc = new TextEncoder();
      return crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveKey"]).then(function (base) {
        return crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(box.salt), iterations: box.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      }).then(function (k) {
        return crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(box.iv) }, k, b64(box.ct));
      }).then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)).files; });
    });
  }
  function boot(files) {
    // 원문은 앱보다 먼저 들어오므로 임시로 모아 두었다가 app.js 가 이어받습니다.
    window.__PRE_T = {};
    window.__registerTranscript = function (id, t) { window.__PRE_T[id] = t; };
    files.forEach(function (f) { (0, eval)(f[1]); });
    return loadScript("assets/docx.js").then(function () { return loadScript("assets/app.js"); }).then(function () {
      document.body.classList.remove("locked");
      var g = document.getElementById("gate"); if (g) g.remove();
    });
  }
  function tryPw(pw, silent) {
    btn.disabled = true; err.textContent = silent ? "" : "확인 중…";
    return decrypt(pw).then(function (files) {
      return boot(files);
    }).catch(function (e) {
      btn.disabled = false;
      if (silent) { err.textContent = ""; return; }
      err.textContent = e && e.message === "load" ? "데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." : "비밀번호가 맞지 않습니다.";
      input.select();
    });
  }
  form.addEventListener("submit", function (e) { e.preventDefault(); if (input.value) tryPw(input.value, false); });
  // 비밀번호는 저장하지 않습니다. 새로고침·새 탭마다 다시 입력합니다.
  try { sessionStorage.removeItem("fineGatePw"); } catch (e) {}
  input.focus();
})();
