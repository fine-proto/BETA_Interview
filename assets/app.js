(function () {
  "use strict";

  var IV = window.INTERVIEWS || [];
  var OV = window.OVERVIEW || {};
  var FEATURES = window.FEATURES || [];
  var BASE = window.BASELINE_KEYS || [];
  var SURVEYS = window.SURVEYS || {};
  var LEVELS = window.SURVEY_LEVELS || ["매우 관심있음", "관심있음", "보통", "관심없음", "전혀 관심없음"];
  var TRANSCRIPTS = window.__PRE_T || {};
  var main = document.getElementById("main");

  var SENTI = { pos: "긍정", mix: "조건부", neu: "중립", neg: "부정", na: "미확인" };
  var DAYS = ["일", "월", "화", "수", "목", "금", "토"];
  var MOD = "진행자";
  var SEC = "구분"; // 원문의 섹션 제목·메모 행

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function reEsc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function norm(s) { return String(s || "").toLowerCase().replace(/\s+/g, ""); }
  function fmtDate(d, t) {
    if (!d) return "";
    var p = d.split("-"), dt = new Date(+p[0], +p[1] - 1, +p[2]);
    var s = p[0] + "." + p[1] + "." + p[2] + " (" + DAYS[dt.getDay()] + ")";
    return t ? s + " " + t : s;
  }
  function byId(id) { for (var i = 0; i < IV.length; i++) if (IV[i].id === id) return IV[i]; return null; }
  function sorted() {
    return IV.slice().sort(function (a, b) {
      var ka = a.date + " " + (a.time || "99:99") + a.id, kb = b.date + " " + (b.time || "99:99") + b.id;
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
  }
  function typeBadge(iv) {
    return iv.type === "리허설"
      ? '<span class="badge rehearsal">리허설</span>'
      : '<span class="badge main-iv">' + esc(iv.type || "본 인터뷰") + "</span>";
  }
  function senti(k) { k = k || "na"; return '<span class="senti ' + k + '">' + SENTI[k] + "</span>"; }
  function featOf(iv, key) {
    var f = iv.features || [];
    for (var i = 0; i < f.length; i++) if (f[i].key === key) return f[i];
    return null;
  }
  function featName(key) {
    for (var i = 0; i < FEATURES.length; i++) if (FEATURES[i].key === key) return FEATURES[i].name;
    return key;
  }
  function featAliases(key) {
    for (var i = 0; i < FEATURES.length; i++) if (FEATURES[i].key === key) return [FEATURES[i].name].concat(FEATURES[i].aliases || []);
    return [];
  }
  function featCore(key) {
    for (var i = 0; i < FEATURES.length; i++) if (FEATURES[i].key === key) return [FEATURES[i].name].concat(FEATURES[i].core || []);
    return [];
  }
  function quoteObj(q) { return typeof q === "string" ? { text: q } : q; }
  function trLink(id, at, hl) {
    var qs = [];
    if (at) qs.push("at=" + encodeURIComponent(at));
    if (hl) qs.push("hl=" + encodeURIComponent(hl));
    return "#/i/" + encodeURIComponent(id) + "/transcript" + (qs.length ? "?" + qs.join("&") : "");
  }
  // highlight terms (space-insensitive) in already-escaped-safe way
  function hlText(text, terms, maxLen) {
    var raw = String(text || "");
    var pats = (terms || []).filter(function (t) { return t && t.replace(/\s/g, "").length >= 1; })
      .map(function (t) { return t.replace(/\s+/g, "").split("").map(reEsc).join("\\s*"); });
    var re = pats.length ? new RegExp("(" + pats.join("|") + ")", "gi") : null;
    if (maxLen && raw.length > maxLen) {
      var m = re ? re.exec(raw) : null, pos = m ? m.index : 0;
      if (re) re.lastIndex = 0;
      var start = Math.max(0, pos - Math.floor(maxLen / 3));
      raw = (start > 0 ? "…" : "") + raw.slice(start, start + maxLen) + (start + maxLen < raw.length ? "…" : "");
    }
    if (!re) return esc(raw);
    var out = "", last = 0, mm;
    re.lastIndex = 0;
    while ((mm = re.exec(raw))) {
      if (!mm[0]) { re.lastIndex++; continue; }
      out += esc(raw.slice(last, mm.index)) + "<mark>" + esc(mm[0]) + "</mark>";
      last = mm.index + mm[0].length;
    }
    return out + esc(raw.slice(last));
  }

  // ---------- transcripts ----------
  window.__registerTranscript = function (id, turns) { TRANSCRIPTS[id] = turns; };
  function loadTranscript(id, cb) {
    if (TRANSCRIPTS[id]) return cb(TRANSCRIPTS[id]);
    var s = document.createElement("script");
    s.src = "data/transcripts/" + encodeURIComponent(id) + ".js?v=" + (OV.updated || "");
    s.onload = function () { cb(TRANSCRIPTS[id] || null); };
    s.onerror = function () { cb(null); };
    document.body.appendChild(s);
  }
  function loadAllTranscripts(cb) {
    var left = IV.length;
    if (!left) return cb();
    IV.forEach(function (iv) { loadTranscript(iv.id, function () { if (--left === 0) cb(); }); });
  }
  function findTurn(turns, phrase) {
    if (!turns || !phrase) return -1;
    var n = norm(phrase);
    for (var i = 0; i < turns.length; i++) if (norm(turns[i].x).indexOf(n) >= 0) return i;
    return -1;
  }
  function prevModTurn(turns, i) {
    for (var k = i - 1; k >= 0 && k >= i - 4; k--) if (turns[k].s === MOD) return turns[k];
    return null;
  }

  // ---------- sidebar ----------
  function renderNav(activeId, overviewActive, page) {
    var list = sorted(), html = "", lastDate = null;
    list.forEach(function (iv) {
      if (iv.date !== lastDate) {
        html += '<div class="nav-date">' + esc(fmtDate(iv.date)) + "</div>";
        lastDate = iv.date;
      }
      html += '<a class="nav-item' + (iv.id === activeId ? " active" : "") + '" href="#/i/' + esc(iv.id) + '">' +
        '<div class="nav-item-top"><span class="nav-name">' + esc(iv.name) + "</span>" + typeBadge(iv) + "</div>" +
        '<div class="nav-meta">' + esc(fmtDate(iv.date, iv.time)) + (iv.duration ? " · " + esc(iv.duration) : "") + "</div>" +
        (iv.persona ? '<div class="nav-meta">' + esc(iv.persona) + "</div>" : "") +
        "</a>";
    });
    document.getElementById("navList").innerHTML = html || '<div class="nav-meta" style="padding:0 12px">아직 인터뷰가 없습니다.</div>';
    document.getElementById("navCount").textContent = "(" + IV.length + ")";
    document.getElementById("navOverview").classList.toggle("active", !!overviewActive);
    var nr = document.getElementById("navRecruit"), ns = document.getElementById("navSchedule");
    if (nr) nr.classList.toggle("active", page === "recruit");
    if (ns) ns.classList.toggle("active", page === "schedule");
  }

  // ---------- overview (탭: 요약 / 기능별 분석 / 사용자 유형·설문 / 참고 자료) ----------
  var BADGE = { keep: "유지", improve: "개선", review: "재검토" };
  var OV_TABS = [["summary", "요약"], ["features", "기능별 분석"], ["ideas", "아이디어/제안"], ["types", "사용자 유형·설문"], ["aiexpect", "AI 기대"], ["ref", "참고 자료"]];
  var onlyMain = false;
  var ftSort = { key: "", dir: "" }; // 기능별 분석 표 정렬 상태
  try { onlyMain = localStorage.getItem("ovOnlyMain") === "1"; } catch (e) {}

  var VERDICT_GUIDE = '<div class="vguide"><span><b>점수</b> 써보고 싶은 정도(인터뷰 직후 설문)</span><span><b>판정</b> 인터뷰 내용으로 본 보완 범위 — ' +
    '<span class="vbadge keep">유지</span> 지금 방향 그대로 · <span class="vbadge improve">개선</span> 방향은 맞고 보완 필요 · <span class="vbadge review">재검토</span> 이름·구조·역할부터 다시 설계</span></div>';
  function badge(k) { return k ? '<span class="vbadge ' + k + '">' + BADGE[k] + "</span>" : ""; }
  function ovList() {
    var l = sorted();
    return onlyMain ? l.filter(function (i) { return i.type !== "리허설"; }) : l;
  }
  function postInterestByFeature(list) {
    // { featureKey: [{menu, avg, n, up, down}] }
    var MAP = window.SURVEY_MENU_MAP || {}, POSTS = window.POST_SURVEYS || {}, PRES = window.SURVEYS || {};
    var acc = {};
    list.forEach(function (iv) {
      var P = POSTS[iv.id]; if (!P) return;
      var pre = {};
      (PRES[iv.id] ? PRES[iv.id].interest : []).forEach(function (c) { pre[shortMenu(c.name)] = c.level; });
      (P.interest || []).forEach(function (it) {
        var m = shortMenu(it.name), a = lvScore(it.level), b = lvScore(pre[m]);
        if (!a) return;
        acc[m] = acc[m] || { menu: m, sum: 0, n: 0, up: 0, down: 0 };
        acc[m].sum += a; acc[m].n++;
        if (b) { if (a > b) acc[m].up++; else if (a < b) acc[m].down++; }
      });
    });
    var out = {};
    Object.keys(acc).forEach(function (m) {
      (MAP[m] || []).forEach(function (k) { (out[k] = out[k] || []).push({ menu: m, avg: acc[m].sum / acc[m].n, n: acc[m].n, up: acc[m].up, down: acc[m].down }); });
    });
    // 설문 문항이 없는 기능: 인터뷰 반응으로 점수 대체 (긍정 5, 조건부·중립 3, 부정 1)
    var SV = { pos: 5, mix: 3, neu: 3, neg: 1 };
    FEATURES.forEach(function (F) {
      if (out[F.key]) return;
      var sum = 0, n = 0;
      list.forEach(function (iv) { var f = featOf(iv, F.key); if (f && SV[f.sentiment] != null) { sum += SV[f.sentiment]; n++; } });
      if (n) out[F.key] = [{ menu: "인터뷰 반응 기준", avg: sum / n, n: n, up: 0, down: 0, interview: true }];
    });
    return out;
  }
  function interestCell(arr) {
    if (!arr || !arr.length) return '<span class="muted">-</span>';
    return arr.map(function (x) {
      return '<div class="pi"><b>' + (Math.round(x.avg * 10) / 10) + '</b><span class="muted">/5</span>' +
        (arr.length > 1 || x.menu ? ' <span class="pi-menu">' + esc(x.menu) + "</span>" : "") +
        (x.up ? ' <span class="int-delta up">▲' + x.up + "</span>" : "") + (x.down ? ' <span class="int-delta down">▼' + x.down + "</span>" : "") + "</div>";
    }).join("");
  }
  function sentiDist(list, key) {
    var cnt = { pos: 0, mix: 0, neu: 0, neg: 0 }, total = 0;
    list.forEach(function (iv) { var f = featOf(iv, key), k = f ? f.sentiment : "na"; if (cnt[k] != null) { cnt[k]++; total++; } });
    var bar = '<div class="dist">' + ["pos", "mix", "neu", "neg"].map(function (k) {
      return cnt[k] ? '<span class="' + k + '" style="width:' + (cnt[k] / total * 100) + '%"></span>' : "";
    }).join("") + "</div>";
    var txt = ["pos", "mix", "neu", "neg"].filter(function (k) { return cnt[k]; }).map(function (k) { return SENTI[k] + " " + cnt[k]; }).join(" · ");
    return bar + '<div class="dist-txt">' + (txt || "응답 없음") + "</div>";
  }

  function renderOverview(params) {
    var tab = params && params.tab;
    if (!OV_TABS.some(function (t) { return t[0] === tab; })) tab = "summary";
    var list = ovList(), all = sorted();
    var mainCount = all.filter(function (i) { return i.type !== "리허설"; }).length;

    var h = '<section class="card hero ov-hero"><div class="detail-head"><div><div class="eyebrow">전체 요약 분석</div><h1>사전 인터뷰 종합</h1>' +
      '<div class="meta-row"><span><b>인터뷰</b> ' + all.length + "명 (본 인터뷰 " + mainCount + " · 리허설 " + (all.length - mainCount) + ")</span>" +
      (OV.updated ? "<span><b>최종 반영</b> " + esc(OV.updated) + "</span>" : "") + "</div></div>" +
      '<label class="toggle"><input type="checkbox" id="onlyMain"' + (onlyMain ? " checked" : "") + '><span class="tg"></span>본 인터뷰만 보기</label></div>' +
      '<p class="lead">' + esc(OV.summary || "") + "</p></section>";
    h += '<div class="tabs ov-tabs" role="tablist">' + OV_TABS.map(function (t) {
      return '<a role="tab" class="tab' + (t[0] === tab ? " on" : "") + '" href="#/?tab=' + t[0] + '">' + t[1] + "</a>";
    }).join("") + "</div>";
    if (onlyMain) h += '<div class="note" style="margin:0 0 14px">리허설 ' + (all.length - mainCount) + "건을 빼고 집계한 화면입니다. 핵심 결론·판정 문구는 전체 인터뷰 기준입니다.</div>";

    if (tab === "summary") h += ovSummary(list);
    else if (tab === "features") h += ovFeatures(list);
    else if (tab === "ideas") h += ovIdeas(list);
    else if (tab === "types") h += ovTypes(list);
    else if (tab === "aiexpect") h += ovAiExpect(list);
    else h += ovRef(list);

    main.innerHTML = h;
    var onTab = main.querySelector(".ov-tabs .tab.on"), bar = main.querySelector(".ov-tabs");
    if (onTab && bar && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = onTab.offsetLeft - (bar.clientWidth - onTab.offsetWidth) / 2;
    document.getElementById("onlyMain").addEventListener("change", function () {
      onlyMain = this.checked;
      try { localStorage.setItem("ovOnlyMain", onlyMain ? "1" : "0"); } catch (e) {}
      renderOverview({ tab: tab });
    });
    Array.prototype.forEach.call(main.querySelectorAll(".voice-link[data-find]"), function (a) {
      a.addEventListener("click", function (e) {
        var find = a.getAttribute("data-find"); if (!find) return;
        e.preventDefault();
        var id = a.getAttribute("data-iv");
        loadTranscript(id, function (turns) {
          var i = findTurn(turns, find);
          location.hash = trLink(id, i >= 0 ? turns[i].t : "", find).slice(1);
        });
      });
    });
    var srcLoaded = {};
    function fillIdeaSrc(id) {
      if (srcLoaded[id]) return; srcLoaded[id] = true;
      loadTranscript(id, function (turns) {
        Array.prototype.forEach.call(main.querySelectorAll('.idea-tip[data-iv="' + id + '"]'), function (tip) {
          var body = tip.querySelector(".idea-src-body"); if (!body) return;
          var finds = []; try { finds = JSON.parse(tip.getAttribute("data-sfind") || "[]"); } catch (e) {}
          var seen = {}, html = "";
          finds.forEach(function (fd) {
            var idx = findTurn(turns, fd); if (idx < 0 || seen[idx]) return; seen[idx] = true;
            var t = turns[idx], prev = prevModTurn(turns, idx);
            html += '<div class="idea-src-item">' +
              (prev ? '<div class="pop-turn mod"><b>진행자</b> <span class="turn-time">' + esc(prev.t) + "</span><p>" + hlText(prev.x, [], 120) + "</p></div>" : "") +
              '<div class="pop-turn"><b>' + esc(t.s) + '</b> <span class="turn-time">' + esc(t.t) + "</span><p>" + hlText(t.x, [fd], 220) + "</p></div>" +
              '<a class="pop-link" href="' + trLink(id, t.t, fd) + '">원문에서 보기 →</a></div>';
          });
          body.innerHTML = html || '<div class="muted" style="font-size:12px">원문에서 해당 부분을 찾지 못했습니다.</div>';
        });
      });
    }
    Array.prototype.forEach.call(main.querySelectorAll(".idea-tip[data-iv]"), function (tip) {
      var go = function () { fillIdeaSrc(tip.getAttribute("data-iv")); };
      tip.addEventListener("mouseenter", go); tip.addEventListener("focusin", go);
    });
    Array.prototype.forEach.call(main.querySelectorAll("[data-prefv]"), function (el) {
      el.addEventListener("click", function () {
        var k = el.getAttribute("data-prefv");
        Array.prototype.forEach.call(main.querySelectorAll("[data-prefv]"), function (b) { b.classList.toggle("on", b === el); });
        Array.prototype.forEach.call(main.querySelectorAll("[data-prefpane]"), function (p) { p.hidden = p.getAttribute("data-prefpane") !== k; });
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll("[data-aif]"), function (el) {
      el.addEventListener("click", function () {
        var k = el.getAttribute("data-aif");
        Array.prototype.forEach.call(main.querySelectorAll("[data-aif]"), function (b) { b.classList.toggle("on", b.getAttribute("data-aif") === k); });
        Array.prototype.forEach.call(main.querySelectorAll("[data-ait]"), function (c) { c.hidden = !!k && (" " + c.getAttribute("data-ait") + " ").indexOf(" " + k + " ") < 0; });
        var lab = main.querySelector(".ai-people-label"); if (lab) lab.textContent = k ? "‘" + el.getAttribute("data-ainame") + "’ 기대를 말한 인터뷰이" : "인터뷰이별 답변";
        if (k) { var t = main.querySelector(".ai-people-label"); if (t && t.scrollIntoView && el.classList.contains("ai-theme")) t.scrollIntoView({ behavior: "smooth", block: "start" }); }
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll("[data-ideaf]"), function (el) {
      el.addEventListener("click", function () {
        var k = el.getAttribute("data-ideaf");
        Array.prototype.forEach.call(main.querySelectorAll("[data-ideaf]"), function (b) { b.classList.toggle("on", b === el); });
        Array.prototype.forEach.call(main.querySelectorAll("[data-ideag]"), function (g) { g.hidden = !!k && g.getAttribute("data-ideag") !== k; });
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll("th.sortable, .sort-chip[data-sort]"), function (el) {
      el.addEventListener("click", function () {
        var k = el.getAttribute("data-sort");
        if (!k) ftSort = { key: "", dir: "" };
        else if (ftSort.key === k) ftSort = ftSort.dir === "desc" ? { key: k, dir: "asc" } : { key: "", dir: "" };
        else ftSort = { key: k, dir: k === "name" || k === "badge" ? "asc" : "desc" };
        renderOverview({ tab: tab });
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll("tr.frow"), function (tr) {
      tr.addEventListener("click", function (e) {
        if (e.target.closest("a")) return;
        location.hash = "#/f/" + tr.getAttribute("data-fkey");
      });
    });
  }

  function ovSummary(list) {
    var POSTS = window.POST_SURVEYS || {}, V = window.VERDICTS || {};
    var posts = list.filter(function (iv) { return POSTS[iv.id]; });
    var ratings = posts.map(function (iv) { return parseFloat(POSTS[iv.id].rating); }).filter(function (n) { return !isNaN(n); });
    var avg = ratings.length ? Math.round(ratings.reduce(function (a, b) { return a + b; }, 0) / ratings.length * 10) / 10 : "-";
    var ok = posts.filter(function (iv) { return /괜찮/.test(POSTS[iv.id].privacy || ""); }).length;
    var mc = list.filter(function (i) { return i.type !== "리허설"; }).length;
    var h = '<div class="stats" style="grid-template-columns:repeat(3,1fr);margin-top:0">' +
      stat("인터뷰", list.length + "명", "본 인터뷰 " + mc + " · 리허설 " + (list.length - mc)) +
      stat("써본 뒤 사용 의향", avg + " / 5", "인터뷰 직후 설문 " + posts.length + "명 평균") +
      stat("위치 포함 주행 기록 전송", ok + " / " + posts.length + "명", "'기능 쓰려면 괜찮다'") + "</div>";

    h += '<section class="section"><h2>핵심 결론 <span class="sub">눌러서 근거 보기</span></h2><div class="concl">';
    (OV.conclusions || []).forEach(function (c, i) {
      var vs = (c.voices || []).filter(function (v) { var iv = byId(v.iv); return iv && list.indexOf(iv) >= 0; });
      h += '<details class="concl-item"><summary><span class="concl-no">' + (i + 1) + '</span><span class="concl-main"><span class="concl-title">' + esc(c.title) + "</span>" +
        ((c.evidence || vs.length) ? '<span class="concl-meta">' + (c.evidence ? '<span class="concl-ev">' + esc(c.evidence) + "</span>" : "") +
          (vs.length ? '<span class="concl-vc">발언 ' + vs.length + "</span>" : "") + "</span>" : "") + "</span></summary>" +
        '<div class="concl-body"><p>' + esc(c.detail || "") + "</p>" +
        (vs.length ? '<div class="voices"><div class="voices-label">테스터 발언</div>' + vs.map(function (v) {
          var iv = byId(v.iv);
          return '<div class="voice"><div class="voice-head"><a class="voice-who" href="#/i/' + esc(iv.id) + '">' + esc(iv.name) + "</a>" +
            (iv.type === "리허설" ? '<span class="badge rehearsal">리허설</span>' : "") +
            (v.about ? '<span class="voice-about">' + esc(v.about) + "</span>" : "") +
            '<a class="voice-link" href="' + trLink(iv.id) + '" data-iv="' + esc(iv.id) + '" data-find="' + esc(v.find || "") + '">원문 →</a></div>' +
            '<div class="voice-text">“' + esc(v.text) + "”</div></div>";
        }).join("") + "</div>" : "") + "</div></details>";
    });
    h += "</div></section>";

    // 판정 요약
    var groups = { keep: [], improve: [], review: [] }, PI = postInterestByFeature(list);
    var topScore = function (F) { var a = PI[F.key] || []; return a.length ? Math.max.apply(null, a.map(function (x) { return x.avg; })) : -1; };
    FEATURES.forEach(function (F) { var v = V[F.key]; if (v && groups[v.badge]) groups[v.badge].push(F); });
    var scoreHtml = function (F) {
      var a = PI[F.key] || [];
      if (!a.length) return '<span class="vscore none">-</span>';
      return a.map(function (x) {
        var r = Math.round(x.avg * 10) / 10, cls = x.avg >= 4 ? "hi" : x.avg >= 3 ? "mid" : "lo";
        var tip = x.interview ? "설문 문항 없음 · 인터뷰 반응 " + x.n + "명 기준(긍정 5·조건부/중립 3·부정 1)" : x.menu + " · " + x.n + "명 평균";
        return '<span class="vscore ' + cls + (x.interview ? " iv" : "") + '" title="' + esc(tip) + '">' + (a.length > 1 ? '<i>' + esc(x.menu) + "</i>" : (x.interview ? "<i>인터뷰</i>" : "")) + "<b>" + r.toFixed(1) + "</b></span>";
      }).join("");
    };
    h += '<section class="section"><h2>기능 판정 <span class="sub">점수는 인터뷰 직후 설문의 \'먼저 써보고 싶은 기능\' 평균(5점 만점, ' + posts.length + '명), \'인터뷰\' 표시는 설문 문항이 없어 인터뷰 반응으로 낸 점수 · 자세한 근거는 \'기능별 분석\' 탭</span></h2>' + VERDICT_GUIDE + '<div class="vsum">';
    ["keep", "improve", "review"].forEach(function (k) {
      groups[k].sort(function (a, b) { return topScore(b) - topScore(a); });
      h += '<div class="vsum-col ' + k + '"><div class="vsum-head">' + badge(k) + ' <b>' + groups[k].length + "</b></div>" +
        groups[k].map(function (F) { return '<a class="vsum-item" href="#/f/' + F.key + '"><span class="vsum-row"><span class="vsum-name">' + esc(F.name) + '</span><span class="vscores">' + scoreHtml(F) + '</span></span><span class="muted">' + esc((V[F.key] || {}).line || "") + "</span></a>"; }).join("") + "</div>";
    });
    h += "</div></section>";

    if ((OV.decisions || []).length) {
      h += '<section class="section"><h2>지금 결정이 필요한 것</h2><div class="decisions">' +
        OV.decisions.map(function (d, i) { return '<div class="decision"><div class="decision-no">' + (i + 1) + "</div><div><h3>" + esc(d.title) + "</h3><p>" + esc(d.why) + "</p></div></div>"; }).join("") +
        "</div></section>";
    }
    return h;
  }

  function ovFeatures(list) {
    var V = window.VERDICTS || {}, PI = postInterestByFeature(list);
    var order = { keep: 0, improve: 1, review: 2 };
    var rank = function (k) { var b = (V[k] || {}).badge; return b in order ? order[b] : 9; };
    var interestOf = function (k) { var a = PI[k] || []; return a.length ? Math.max.apply(null, a.map(function (x) { return x.avg; })) : null; };
    var reactionOf = function (k) {
      var p = 0, t = 0;
      list.forEach(function (iv) { var f = featOf(iv, k), s = f ? f.sentiment : "na"; if (s === "na") return; t++; p += s === "pos" ? 1 : s === "mix" ? 0.5 : 0; });
      return t ? p / t : null;
    };
    var sortVal = {
      name: function (F) { return F.name; },
      badge: function (F) { return rank(F.key); },
      reaction: function (F) { return reactionOf(F.key); },
      interest: function (F) { return interestOf(F.key); }
    };
    var feats = FEATURES.slice().sort(function (a, b) { return rank(a.key) - rank(b.key); });
    if (ftSort.key && sortVal[ftSort.key]) {
      var fn = sortVal[ftSort.key], sgn = ftSort.dir === "asc" ? 1 : -1;
      feats.sort(function (a, b) {
        var x = fn(a), y = fn(b);
        if (x == null && y == null) return rank(a.key) - rank(b.key);
        if (x == null) return 1; if (y == null) return -1;
        var c = typeof x === "string" ? x.localeCompare(y, "ko") : x - y;
        return c ? c * sgn : rank(a.key) - rank(b.key);
      });
    }
    var th = function (key, label, tip) {
      var on = ftSort.key === key, arrow = on ? (ftSort.dir === "asc" ? "▲" : "▼") : "↕";
      return '<th class="sortable' + (on ? " on" : "") + '" data-sort="' + key + '" title="' + esc(tip) + '"><span>' + label + '</span> <span class="sort-ic">' + arrow + "</span></th>";
    };
    var h = '<div class="legend">' + ["pos", "mix", "neu", "neg"].map(senti).join("") +
      '<span class="muted" style="margin-left:6px">행을 누르면 기능별 정리 페이지(판정 근거·핵심 결론·테스터별 반응·설문 변화)로 이동합니다. 제목을 누르면 정렬됩니다.</span></div>';
    h += VERDICT_GUIDE;
    h += '<div class="sortbar"><span class="muted">정렬</span>' + [["interest", "관심도"], ["reaction", "인터뷰 반응"], ["badge", "판정"], ["name", "기능명"]].map(function (o) {
      var on = ftSort.key === o[0];
      return '<button type="button" class="sort-chip' + (on ? " on" : "") + '" data-sort="' + o[0] + '">' + o[1] + (on ? (ftSort.dir === "asc" ? " ▲" : " ▼") : "") + "</button>";
    }).join("") + (ftSort.key ? '<button type="button" class="sort-chip reset" data-sort="">기본 순서</button>' : "") + "</div>";
    h += '<div class="table-wrap"><table class="ftable"><thead><tr>' + th("name", "기능", "기능명 가나다순") + th("badge", "판정", "유지 → 개선 → 재검토") + "<th>한 줄 결론</th>" +
      th("reaction", "인터뷰 반응 (" + list.length + "명)", "긍정 1, 조건부 0.5, 중립·부정 0으로 계산한 평균") + th("interest", "써본 뒤 관심도", "인터뷰 직후 설문 평균(5점). 문항이 둘이면 높은 쪽 기준") + "</tr></thead><tbody>";
    feats.forEach(function (F) {
      var v = V[F.key] || {};
      h += '<tr class="frow" data-fkey="' + esc(F.key) + '"><td class="rowhead"><a href="#/f/' + esc(F.key) + '">' + esc(F.name) + ' <span class="caret">›</span></a></td><td>' + badge(v.badge) + "</td><td>" + esc(v.line || "") + "</td><td>" + sentiDist(list, F.key) + "</td><td>" + interestCell(PI[F.key]) + "</td></tr>";
    });
    h += "</tbody></table></div>";
    h += '<p class="muted" style="font-size:12px;margin:8px 2px 0">써본 뒤 관심도: 인터뷰 직후 설문의 \'먼저 써보고 싶은 기능\' 평균(5점). ▲▼는 사전 설문보다 오르거나 내린 사람 수입니다. 설문 문항이 없는 기능(위반 신고·예상 수리비)은 인터뷰 반응으로 계산합니다(긍정 5·조건부/중립 3·부정 1).</p>';
    return h;
  }

  function oppText(x) { return typeof x === "string" ? x : (x && x.text) || ""; }

  function ovIdeas(list) {
    var V = window.VERDICTS || {};
    var groups = FEATURES.map(function (F) { return { key: F.key, name: F.name, badge: (V[F.key] || {}).badge, opps: [], tips: [] }; });
    groups.push({ key: "general", name: "앱 전반·하드웨어", badge: "", opps: [], tips: [] });
    var byKey = {}; groups.forEach(function (g) { byKey[g.key] = g; });
    (OV.opportunities || []).forEach(function (x) {
      var k = typeof x === "string" ? "general" : (x.key || "general");
      (byKey[k] || byKey.general).opps.push(oppText(x));
    });
    list.forEach(function (iv) {
      (iv.features || []).forEach(function (f) {
        if (f.suggestion && byKey[f.key]) byKey[f.key].tips.push({ iv: iv, f: f });
      });
      // 기능 반응에 묶이지 않는 제안 (interviews.js ideas: [{ key, text, sfind }])
      (iv.ideas || []).forEach(function (d) {
        var g = byKey[d.key] || byKey.general;
        g.tips.push({ iv: iv, f: { suggestion: d.text, sfind: d.sfind || [], sentiment: "", reaction: d.ctx || "" } });
      });
    });
    var total = groups.reduce(function (n, g) { return n + g.tips.length; }, 0);
    var oppTotal = groups.reduce(function (n, g) { return n + g.opps.length; }, 0);
    var h = '<p class="muted ideas-intro">인터뷰에서 테스터가 낸 제안 ' + total + '건과, 이를 묶은 종합 제안 ' + oppTotal + '건을 기능별로 모았습니다. 테스터 제안에 마우스를 올리면(모바일은 탭) 그 제안이 나온 원문이 펼쳐집니다.</p>';
    h += '<div class="idea-filter" role="group">' + '<button type="button" class="sort-chip on" data-ideaf="">전체 <b>' + (total + oppTotal) + "</b></button>" +
      groups.filter(function (g) { return g.tips.length || g.opps.length; }).map(function (g) {
        return '<button type="button" class="sort-chip" data-ideaf="' + g.key + '">' + esc(g.name) + " <b>" + (g.tips.length + g.opps.length) + "</b></button>";
      }).join("") + "</div>";
    h += '<div class="ideas">';
    groups.forEach(function (g) {
      if (!g.tips.length && !g.opps.length) return;
      var q = (g.key === "general" ? "앱" : g.name.replace(/\(.*\)/, "").split("·")[0]) + " 아이디어";
      h += '<section class="card idea-group" data-ideag="' + g.key + '"><div class="idea-head"><h3>' + esc(g.name) + "</h3>" + badge(g.badge) +
        '<span class="muted idea-count">테스터 제안 ' + g.tips.length + (g.opps.length ? " · 종합 " + g.opps.length : "") + "</span>" +
        '<a class="idea-search" href="#/search?q=' + encodeURIComponent(q) + '">관련 발언 검색 →</a></div>';
      if (g.opps.length) h += '<div class="idea-sub">종합 제안</div><ul class="idea-opps">' + g.opps.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>";
      if (g.tips.length) {
        h += '<div class="idea-sub">테스터 제안</div><div class="idea-tips">' + g.tips.map(function (x) {
          return '<div class="idea-tip" tabindex="0" data-iv="' + esc(x.iv.id) + '" data-sfind="' + esc(JSON.stringify(x.f.sfind || [])) + '"><div class="idea-who"><a href="#/i/' + esc(x.iv.id) + '">' + esc(x.iv.name) + "</a>" +
            (x.iv.type === "리허설" ? '<span class="badge rehearsal">리허설</span>' : "") + (x.f.sentiment ? senti(x.f.sentiment) : "") + "</div>" +
            '<div class="idea-text">' + esc(x.f.suggestion) + "</div>" +
            (x.f.reaction ? '<div class="idea-ctx muted">반응 · ' + esc(x.f.reaction) + "</div>" : "") +
            ((x.f.sfind || []).length ? '<div class="idea-src"><div class="idea-src-label">원문</div><div class="idea-src-body"><div class="loading" style="padding:4px 0">원문 불러오는 중…</div></div></div><div class="idea-hint">마우스를 올리면 원문 ▾</div>' : "") + "</div>";
        }).join("") + "</div>";
      }
      h += "</section>";
    });
    h += "</div>";
    return h;
  }

  // 'AI 기대' 탭 — data/overview.js AI_EXPECT
  function ovAiExpect(list) {
    var A = window.AI_EXPECT;
    if (!A) return '<div class="card muted">데이터가 없습니다.</div>';
    var ids = {}; list.forEach(function (iv) { ids[iv.id] = iv; });
    var people = (A.people || []).filter(function (p) { return ids[p.iv]; });
    var tname = {}; (A.themes || []).forEach(function (t) { tname[t.key] = t.title; });
    var h = '<div class="card ai-q"><div class="ai-q-label">인터뷰 질문</div><div class="ai-q-text">“' + esc(A.question) + '”</div>' +
      '<div class="muted ai-q-meta">답변 ' + people.length + "명" + (A.note ? " · " + esc(A.note) : "") + "</div></div>";
    h += '<section class="card"><h3 class="ai-h">종합 결론</h3><ol class="ai-concl">' + (A.conclusions || []).map(function (c) {
      return '<li><div class="ai-concl-title">' + esc(c.title) + (c.evidence ? ' <span class="chip">' + esc(c.evidence) + "</span>" : "") + '</div><p>' + esc(c.body) + "</p></li>";
    }).join("") + "</ol>" + (onlyMain ? '<div class="muted" style="font-size:12px">결론 문구는 전체 인터뷰 기준입니다.</div>' : "") + "</section>";
    h += '<section class="card"><h3 class="ai-h">비슷한 기대끼리 모아보기</h3><p class="muted ai-sub">한 사람이 여러 기대를 말한 경우 각 묶음에 함께 셉니다. 묶음을 누르면 아래에 해당 인터뷰이만 보입니다.</p><div class="ai-themes">';
    (A.themes || []).forEach(function (t) {
      var mem = people.filter(function (p) { return (p.themes || []).indexOf(t.key) >= 0; });
      var pct = people.length ? Math.round(mem.length / people.length * 100) : 0;
      h += '<button type="button" class="ai-theme' + (t.key === "unclear" ? " neg" : "") + '" data-aif="' + t.key + '" data-ainame="' + esc(t.title) + '">' +
        '<div class="ai-theme-top"><span class="ai-theme-title">' + esc(t.title) + '</span><b class="ai-theme-n">' + mem.length + "명</b></div>" +
        '<div class="ai-bar"><span style="width:' + pct + '%"></span></div>' +
        '<div class="ai-theme-desc">' + esc(t.desc) + "</div>" +
        '<div class="ai-theme-who">' + (mem.length ? mem.map(function (p) { return '<span class="ai-who-chip">' + esc(ids[p.iv].name) + "</span>"; }).join("") : '<span class="muted">해당 없음</span>') + "</div></button>";
    });
    h += "</div></section>";
    h += '<div class="ai-people-head"><h3 class="ai-h ai-people-label">인터뷰이별 답변</h3><div class="idea-filter" role="group"><button type="button" class="sort-chip on" data-aif="" data-ainame="">전체 <b>' + people.length + "</b></button>" +
      (A.themes || []).map(function (t) {
        var n = people.filter(function (p) { return (p.themes || []).indexOf(t.key) >= 0; }).length;
        return n ? '<button type="button" class="sort-chip" data-aif="' + t.key + '" data-ainame="' + esc(t.title) + '">' + esc(t.title.replace(/ AI$/, "").replace(/^(.{0,14}).*$/, "$1")) + " <b>" + n + "</b></button>" : "";
      }).join("") + "</div></div>";
    h += '<p class="muted ideas-intro">카드에 마우스를 올리면(모바일은 탭) 답변이 나온 원문이 펼쳐집니다.</p><div class="idea-tips ai-people">';
    people.forEach(function (p) {
      var iv = ids[p.iv], finds = (p.quotes || []).map(function (q) { return q.find; });
      h += '<div class="idea-tip" tabindex="0" data-ait="' + esc((p.themes || []).join(" ")) + '" data-iv="' + esc(iv.id) + '" data-sfind="' + esc(JSON.stringify(finds)) + '">' +
        '<div class="idea-who"><a href="#/i/' + esc(iv.id) + '">' + esc(iv.name) + "</a>" + (iv.type === "리허설" ? '<span class="badge rehearsal">리허설</span>' : "") +
        (iv.persona ? '<span class="muted ai-persona">' + esc(iv.persona) + "</span>" : "") + "</div>" +
        '<div class="ai-tags">' + (p.themes || []).map(function (k) { return '<span class="ai-tag' + (k === "unclear" ? " neg" : "") + '">' + esc(tname[k] || k) + "</span>"; }).join("") + "</div>" +
        '<div class="idea-text ai-sum">' + esc(p.summary) + "</div>" +
        (p.quotes || []).map(function (q) { return '<blockquote class="ai-quote">“' + esc(q.text) + "”</blockquote>"; }).join("") +
        (finds.length ? '<div class="idea-src"><div class="idea-src-label">원문</div><div class="idea-src-body"><div class="loading" style="padding:4px 0">원문 불러오는 중…</div></div></div><div class="idea-hint">마우스를 올리면 원문 ▾</div>' : "") + "</div>";
    });
    h += "</div>";
    var na = (A.notAsked || []).filter(function (x) { return ids[x.iv]; });
    if (na.length) h += '<div class="muted ai-na">' + na.map(function (x) { return esc(ids[x.iv].name) + " — " + esc(x.note); }).join("<br>") + "</div>";
    return h;
  }

  function ovTypes(list) {
    var h = "";
    if (OV.userTypes && OV.userTypes.length) {
      h += '<section class="section" style="margin-top:0"><h2>사용자 유형 <span class="sub">잠정 분류</span></h2><div class="types">';
      OV.userTypes.forEach(function (t) {
        var mem = (t.members || []).filter(function (id) { return list.some(function (iv) { return iv.id === id; }); });
        h += '<div class="type' + (mem.length ? "" : " dim") + '"><h3>' + esc(t.name) + "</h3><p>" + esc(t.desc) + "</p>" +
          (t.needs ? '<div class="needs"><b>필요한 것</b> · ' + esc(t.needs) + "</div>" : "") +
          '<div class="members">' + mem.map(function (id) { var iv = byId(id); return '<a class="member" href="#/i/' + esc(id) + '">' + esc(iv.name) + "</a>"; }).join("") + "</div></div>";
      });
      h += "</div></section>";
    }
    h += renderTypePref(list);
    h += renderPostOverview(list);
    return h;
  }

  // 유형별 서비스 선호도 — 사용 의향·기능 관심도(인터뷰 후 설문) 자동 집계, 묶음/유형별 전환, 기능×그룹 히트맵
  function renderTypePref(list) {
    var POSTS = window.POST_SURVEYS || {}, PRES = window.SURVEYS || {};
    var LS = { "매우 관심있음": 5, "관심있음": 4, "필요함": 4, "보통": 3, "관심없음": 2, "필요 없음": 2, "전혀 관심없음": 1 };
    var sm = function (n) { return String(n || "").split(" (")[0].replace(/\.$/, "").trim(); };
    var ids = {}; list.forEach(function (iv) { ids[iv.id] = 1; });
    var types = OV.userTypes || [];
    if (!types.length) return "";
    var avg = function (a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; };
    var f1 = function (v) { return v == null ? "-" : (Math.round(v * 10) / 10).toFixed(1); };
    var pInt = function (src, id) { var d = src[id]; if (!d || !d.interest) return null; return avg(d.interest.map(function (x) { return LS[x.level]; }).filter(function (n) { return n; })); };
    var featNames = [];
    Object.keys(POSTS).forEach(function (id) { (POSTS[id].interest || []).forEach(function (x) { var k = sm(x.name); if (featNames.indexOf(k) < 0) featNames.push(k); }); });
    function stats(members) {
      var mem = members.filter(function (id) { return ids[id] && POSTS[id]; });
      var r = avg(mem.map(function (id) { return parseFloat(POSTS[id].rating); }).filter(function (n) { return !isNaN(n); }));
      var post = avg(mem.map(function (id) { return pInt(POSTS, id); }).filter(function (n) { return n != null; }));
      var preM = mem.filter(function (id) { return PRES[id]; });
      var pre = avg(preM.map(function (id) { return pInt(PRES, id); }).filter(function (n) { return n != null; }));
      var postP = avg(preM.map(function (id) { return pInt(POSTS, id); }).filter(function (n) { return n != null; }));
      var freq = {}; mem.forEach(function (id) { var f = POSTS[id].frequency || "-"; freq[f] = (freq[f] || 0) + 1; });
      var feat = {}; featNames.forEach(function (k) {
        feat[k] = avg(mem.map(function (id) { var x = (POSTS[id].interest || []).filter(function (y) { return sm(y.name) === k; })[0]; return x ? LS[x.level] : null; }).filter(function (n) { return n; }));
      });
      return { mem: mem, rating: r, post: post, delta: (pre != null && postP != null) ? postP - pre : null, freq: freq, feat: feat };
    }
    var allIds = []; types.forEach(function (t) { (t.members || []).forEach(function (id) { if (allIds.indexOf(id) < 0) allIds.push(id); }); });
    var total = stats(allIds);
    var groups = (OV.userGroups || []).map(function (g) {
      var mem = []; types.forEach(function (t) { if ((g.types || []).indexOf(t.name) >= 0) mem = mem.concat(t.members || []); });
      return { name: g.name, desc: g.desc || g.types.join(" · "), s: stats(mem) };
    });
    var typeRows = types.map(function (t) { return { name: t.name, desc: "", s: stats(t.members || []) }; });
    function diff(v, base) { if (v == null || base == null) return ""; var d = Math.round((v - base) * 10) / 10; if (Math.abs(d) < 0.05) return '<span class="tp-diff">±0</span>'; return '<span class="tp-diff ' + (d > 0 ? "up" : "down") + '">' + (d > 0 ? "+" : "−") + Math.abs(d).toFixed(1) + "</span>"; }
    function bar(v) { return '<span class="tp-bar"><span style="width:' + (v == null ? 0 : Math.max(0, (v - 1) / 4 * 100)) + '%"></span></span>'; }
    var FO = ["거의 매일", "주 1회 이상", "월 1~2회", "일이 생길 때만"];
    function sortRows(rows) { return rows.slice().sort(function (a, b) { return (b.s.rating || 0) - (a.s.rating || 0) || (b.s.post || 0) - (a.s.post || 0); }); }
    groups = sortRows(groups); typeRows = sortRows(typeRows);
    function dfmt(d) { if (d == null) return '<span class="muted">-</span>'; var r = Math.round(d * 10) / 10; if (Math.abs(r) < 0.05) return '<span class="tp-delta">±0</span>'; return '<span class="tp-delta ' + (r > 0 ? "up" : "down") + '">' + (r > 0 ? "▲ +" : "▼ −") + Math.abs(r).toFixed(1) + "</span>"; }
    function table(rows) {
      var t = '<div class="table-wrap"><table class="tp-table"><thead><tr><th class="rowhead">그룹</th><th>사용 의향 <span class="sub">1~5</span></th><th>기능 관심도 <span class="sub">10개 기능 평균</span></th><th>써본 뒤 변화 <span class="sub">사전→사후</span></th><th>예상 사용 빈도</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        var n = r.s.mem.length, thin = n < 2;
        t += '<tr class="' + (thin ? "tp-thin" : "") + '"><td class="rowhead"><b>' + esc(r.name) + '</b> <span class="tp-n">' + n + "명" + (thin && n ? " · 참고" : "") + "</span>" + (r.desc ? '<div class="tp-desc">' + esc(r.desc) + "</div>" : "") +
          '<div class="tp-mem">' + r.s.mem.map(function (id) { return '<a href="#/i/' + esc(id) + '">' + esc(byId(id).name) + "</a>"; }).join("") + "</div></td>" +
          "<td>" + bar(r.s.rating) + "<b>" + f1(r.s.rating) + "</b>" + diff(r.s.rating, total.rating) + "</td>" +
          "<td>" + bar(r.s.post) + "<b>" + f1(r.s.post) + "</b>" + diff(r.s.post, total.post) + "</td>" +
          "<td>" + dfmt(r.s.delta) + "</td>" +
          '<td class="tp-freq">' + FO.concat(Object.keys(r.s.freq).filter(function (k) { return FO.indexOf(k) < 0; })).filter(function (k) { return r.s.freq[k]; }).map(function (k) { return '<span class="chip">' + esc(k) + " " + r.s.freq[k] + "</span>"; }).join("") + "</td></tr>";
      });
      t += '<tr class="tp-total"><td class="rowhead"><b>전체</b> <span class="tp-n">' + total.mem.length + '명</span></td><td>' + bar(total.rating) + "<b>" + f1(total.rating) + "</b></td><td>" + bar(total.post) + "<b>" + f1(total.post) + "</b></td><td>" +
        dfmt(total.delta) + "</td><td></td></tr>";
      return t + "</tbody></table></div>";
    }
    function heat(rows) {
      var t = '<div class="table-wrap"><table class="tp-heat"><thead><tr><th class="rowhead">기능</th>' + rows.map(function (r) { return "<th>" + esc(r.name) + '<div class="tp-n">' + r.s.mem.length + "명</div></th>"; }).join("") + "<th>전체</th></tr></thead><tbody>";
      var cell = function (v, thin) { if (v == null) return '<td class="tp-cell empty">-</td>'; var a = Math.max(0, (v - 1) / 4); return '<td class="tp-cell' + (thin ? " thin" : "") + '" style="background:rgba(31,79,216,' + (0.08 + a * 0.82).toFixed(2) + ");color:" + (a > 0.55 ? "#fff" : "var(--text)") + '">' + f1(v) + "</td>"; };
      featNames.forEach(function (k) {
        t += '<tr><td class="rowhead">' + esc(k) + "</td>" + rows.map(function (r) { return cell(r.s.feat[k], r.s.mem.length < 2); }).join("") + cell(total.feat[k]) + "</tr>";
      });
      return t + "</tbody></table></div>";
    }
    var h = '<section class="section"><h2>유형별 서비스 선호도 <span class="sub">인터뷰 후 설문 · 자동 집계</span></h2>';
    if (OV.typePrefNote) h += '<div class="card tp-note">' + esc(OV.typePrefNote) + "</div>";
    var hasG = groups.length > 0;
    h += '<div class="tp-switch" role="group">' + (hasG ? '<button type="button" class="sort-chip on" data-prefv="group">묶음 보기</button>' : "") + '<button type="button" class="sort-chip' + (hasG ? "" : " on") + '" data-prefv="type">유형별 보기</button></div>';
    if (hasG) h += '<div data-prefpane="group">' + table(groups) + '<h3 class="tp-h3">기능별 관심도 히트맵</h3>' + heat(groups) + "</div>";
    h += '<div data-prefpane="type"' + (hasG ? " hidden" : "") + ">" + table(typeRows) + '<h3 class="tp-h3">기능별 관심도 히트맵</h3>' + heat(typeRows) + "</div>";
    h += '<p class="muted tp-foot">사용 의향은 \'실제로 블랙박스와 연결해 쓴다면 얼마나 쓸지\'(1~5), 기능 관심도는 인터뷰 직후 설문의 10개 기능 관심도(매우 관심 5 ~ 전혀 관심없음 1) 평균입니다. 써본 뒤 변화는 사전 설문이 있는 사람만 같은 기능으로 비교합니다. 숫자 옆 ±는 전체 평균과의 차이이고, 1명인 그룹은 흐리게 \'참고\'로 표시합니다. \'사고 났을 때, 알아서\'에는 사고분석·예상 수리비·위반 신고가 함께 묶여 있습니다.</p>';
    return h + "</section>";
  }

  function ovRef(list) {
    var h = "";
    if (OV.findings && OV.findings.length) {
      h += '<section class="section" style="margin-top:0"><h2>핵심 발견 전문</h2><div class="findings">';
      OV.findings.forEach(function (f, i) {
        h += '<div class="finding"><div class="finding-no">' + String(i + 1).padStart(2, "0") + "</div>" +
          "<h3>" + esc(f.title) + "</h3><p>" + esc(f.body) + "</p>" +
          (f.evidence ? '<div class="ev">근거: ' + esc(f.evidence) + "</div>" : "") + "</div>";
      });
      h += "</div></section>";
    }
    h += '<section class="section two-col">';
    h += '<div class="card"><h2>기획 반영 후보</h2><ol class="list">' + (OV.opportunities || []).map(function (x) { return "<li>" + esc(oppText(x)) + "</li>"; }).join("") + "</ol></div>";
    h += '<div class="card"><h2>베타테스트에서 확인할 것</h2><ol class="list">' + (OV.betaChecks || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol></div>";
    h += "</section>";
    h += '<section class="section"><h2>사전 사용자 경험 기준선 (Baseline) <span class="sub">베타 결과와 비교할 고정 항목</span></h2>' +
      '<div class="table-wrap"><table><thead><tr><th class="rowhead">항목</th>';
    list.forEach(function (iv) { h += "<th>" + esc(iv.name) + "</th>"; });
    h += "</tr></thead><tbody>";
    BASE.forEach(function (b) {
      h += '<tr><td class="rowhead">' + esc(b.name) + "</td>";
      list.forEach(function (iv) { var v = (iv.baseline || {})[b.key]; h += "<td>" + (v ? esc(v) : '<span class="muted">미확인</span>') + "</td>"; });
      h += "</tr>";
    });
    h += "</tbody></table></div></section>";
    return h;
  }

  function renderPostOverview(list) {
    var POSTS = window.POST_SURVEYS || {}, PRES = window.SURVEYS || {};
    var LS = { "매우 관심있음": 5, "관심있음": 4, "필요함": 4, "보통": 3, "관심없음": 2, "필요 없음": 2, "전혀 관심없음": 1 };
    var sm = function (n) { return String(n || "").split(" (")[0].replace(/\.$/, ""); };
    var rows = list.filter(function (iv) { return POSTS[iv.id]; });
    var h = '<section class="section"><h2>인터뷰 후 설문 <span class="sub">인터뷰 직후 응답 · 자동 집계 · ' + rows.length + "명</span></h2>";
    if (!rows.length) return h + '<div class="card muted">아직 인터뷰 설문 응답이 없습니다.</div></section>';
    var ratings = rows.map(function (iv) { return parseFloat(POSTS[iv.id].rating); }).filter(function (n) { return !isNaN(n); });
    var avg = ratings.length ? Math.round(ratings.reduce(function (a, b) { return a + b; }, 0) / ratings.length * 10) / 10 : "-";
    var ok = rows.filter(function (iv) { return /괜찮/.test(POSTS[iv.id].privacy || ""); }).length;
    h += '<div class="stats" style="grid-template-columns:repeat(3,1fr);margin-top:0">' +
      stat("평균 사용 의향", avg + " / 5", "실제로 연결해 쓴다면") +
      stat("위치 포함 주행 기록 자동 전송", ok + " / " + rows.length + "명", "'기능 쓰려면 괜찮다'") +
      stat("응답", rows.length + "명", "인터뷰 " + list.length + "명 중") + "</div>";
    h += '<div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>테스터</th><th>사용 의향</th><th>예상 사용 빈도</th><th>위치·주행 기록 전송</th><th>지인에게 한 문장 소개</th></tr></thead><tbody>';
    rows.forEach(function (iv) {
      var P = POSTS[iv.id];
      h += '<tr><td class="rowhead"><a href="#/i/' + esc(iv.id) + '">' + esc(iv.name) + "</a></td><td>" + ratingBar(P.rating) + "</td><td>" + esc(P.frequency || "-") +
        "</td><td>" + esc(P.privacy || "-") + "</td><td>" + (P.oneLiner ? "“" + esc(P.oneLiner) + "”" : '<span class="muted">-</span>') + "</td></tr>";
    });
    h += "</tbody></table></div>";
    // 기능 관심도: 사전 → 인터뷰 후 (둘 다 응답한 사람 기준)
    var names = [], agg = {};
    rows.forEach(function (iv) {
      var pre = {};
      (PRES[iv.id] ? PRES[iv.id].interest : []).forEach(function (c) { pre[sm(c.name)] = c.level; });
      (POSTS[iv.id].interest || []).forEach(function (it) {
        var n = sm(it.name);
        if (names.indexOf(n) < 0) { names.push(n); agg[n] = { post: [], pre: [], up: 0, down: 0 }; }
        var a = LS[it.level] || 0, b = LS[pre[n]] || 0;
        if (a) agg[n].post.push(a);
        if (a && b) { agg[n].pre.push(b); if (a > b) agg[n].up++; else if (a < b) agg[n].down++; }
      });
    });
    var mean = function (arr) { return arr.length ? arr.reduce(function (x, y) { return x + y; }, 0) / arr.length : null; };
    h += '<div class="table-wrap" style="margin-top:12px"><table class="matrix"><thead><tr><th class="rowhead">베타에서 먼저 써보고 싶은 기능</th>';
    rows.forEach(function (iv) { h += '<th class="col"><a href="#/i/' + esc(iv.id) + '">' + esc(iv.name) + "</a></th>"; });
    h += "<th>평균 (5점)</th><th>사전 설문 대비</th></tr></thead><tbody>";
    names.forEach(function (n) {
      var A = agg[n], m = mean(A.post), mp = mean(A.pre);
      h += '<tr><td class="rowhead">' + esc(n) + "</td>";
      rows.forEach(function (iv) {
        var it = (POSTS[iv.id].interest || []).filter(function (x) { return sm(x.name) === n; })[0];
        var sc = it ? (LS[it.level] || 0) : 0;
        h += '<td><span class="int-level s' + sc + '" style="font-size:12px">' + esc(it ? it.level : "-") + "</span></td>";
      });
      h += "<td><b>" + (m != null ? (Math.round(m * 10) / 10) : "-") + "</b></td><td>" +
        (A.up ? '<span class="int-delta up">▲' + A.up + "</span> " : "") + (A.down ? '<span class="int-delta down">▼' + A.down + "</span>" : "") +
        (!A.up && !A.down ? '<span class="muted">변화 없음</span>' : "") + "</td></tr>";
    });
    h += '</tbody></table></div><p class="muted" style="font-size:12px;margin:8px 2px 0">점수: 매우 관심있음 5 · 관심있음(필요함) 4 · 보통 3 · 관심없음(필요 없음) 2 · 전혀 관심없음 1. ▲▼는 사전 설문보다 관심도가 오르거나 내린 사람 수입니다.</p></section>';
    return h;
  }
  function stat(label, value, sub) {
    return '<div class="stat"><div class="stat-label">' + esc(label) + '</div><div class="stat-value">' + esc(value) +
      '</div><div class="stat-sub">' + esc(sub || "") + "</div></div>";
  }

  // ---------- interview detail ----------
  var VERDICT_FIELDS = [["substitute", "대체 가능 여부"], ["retention", "계속 쓸 조건"], ["privacy", "위치·주행 기록 수집"], ["change", "써본 뒤 인상"], ["questions", "테스터가 궁금해한 점"]];
  var PROFILE_PREVIEW = 4;

  function sentiStrip(iv) {
    return FEATURES.map(function (F) {
      var f = featOf(iv, F.key), k = f ? f.sentiment : "na";
      return '<span class="strip-item ' + k + '" title="' + esc(SENTI[k] + (f ? " · " + f.reaction : "")) + '"><i></i>' + esc(F.name) + "</span>";
    }).join("");
  }

  function renderInterview(iv) {
    var v = iv.verdict || {};
    var h = "";

    // 1. 한눈에 보기
    h += '<section class="card hero"><div class="detail-head"><div>' +
      '<div class="eyebrow">인터뷰 요약</div>' +
      "<h1>" + esc(iv.name) + " " + typeBadge(iv) + "</h1>" +
      '<div class="meta-row"><span><b>일시</b> ' + esc(fmtDate(iv.date, iv.time)) + "</span>" +
      (iv.duration ? "<span><b>소요</b> " + esc(iv.duration) + "</span>" : "") +
      (iv.source ? "<span><b>구분</b> " + esc(iv.source) + "</span>" : "") +
      (iv.persona ? "<span><b>유형</b> " + esc(iv.persona) + "</span>" : "") + "</div></div>" +
      '<div class="head-actions"><a class="btn primary" href="' + trLink(iv.id) + '">원문 보기 →</a>' +
      '<details class="dl-menu"><summary class="btn">⤓ 내려받기</summary><div class="dl-pop">' +
      '<button type="button" data-dl="summary">요약 (Word)</button>' +
      '<button type="button" data-dl="full">요약 + 원문 (Word)</button></div></details></div></div>' +
      (iv.headline ? '<p class="headline">' + esc(iv.headline) + "</p>" : "") +
      ((iv.tags || []).length ? '<div style="margin-top:12px">' + iv.tags.map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") + "</div>" : "") +
      (iv.caveat ? '<div class="note">' + esc(iv.caveat) + "</div>" : "");
    if ((v.good || []).length || (v.bad || []).length) {
      h += '<div class="glance">' +
        '<div><div class="glance-label">좋았던 기능</div>' + ((v.good || []).map(function (x) { return '<span class="chip-good">' + esc(x) + "</span>"; }).join("") || '<span class="muted">-</span>') + "</div>" +
        '<div><div class="glance-label">쓰지 않을 기능</div>' + ((v.bad || []).map(function (x) { return '<span class="chip-bad">' + esc(x) + "</span>"; }).join("") || '<span class="muted">-</span>') + "</div></div>";
    }
    h += '<div class="glance-label" style="margin-top:14px">기능별 반응</div><div class="strip">' + sentiStrip(iv) + "</div>";
    h += "</section>";

    // section nav
    var secs = [["sec-insight", "핵심 인사이트", (iv.insights || []).length], ["sec-quote", "인상적인 발언", (iv.quotes || []).length],
      ["sec-feature", "기능별 반응", (iv.features || []).length], ["sec-verdict", "종합 평가", VERDICT_FIELDS.some(function (p) { return v[p[0]]; })],
      ["sec-profile", "프로필", (iv.profile || []).length], ["sec-survey", "설문", true], ["sec-baseline", "기준선", !!iv.baseline]];
    h += '<nav class="secnav">' + secs.filter(function (s) { return s[2]; }).map(function (s) {
      return '<button type="button" data-go="' + s[0] + '">' + s[1] + "</button>";
    }).join("") + "</nav>";

    // 2. 핵심 인사이트
    if ((iv.insights || []).length) {
      h += '<section class="section" id="sec-insight"><h2>핵심 인사이트</h2><div class="card"><ol class="list">' +
        iv.insights.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol></div></section>";
    }

    // 3. 인상적인 발언
    if ((iv.quotes || []).length) {
      h += '<section class="section" id="sec-quote"><h2>인상적인 발언 <span class="sub">마우스를 올리면 원문 맥락이 보입니다</span></h2><div class="quotes">';
      iv.quotes.forEach(function (q, i) {
        q = quoteObj(q);
        h += '<div class="quote" tabindex="0" data-qi="' + i + '">' +
          (q.topic ? '<div class="quote-topic">' + esc(q.topic) + "</div>" : "") +
          '<div class="quote-text">“' + esc(q.text) + "”</div>" +
          '<div class="quote-pop" id="qpop-' + i + '"><div class="loading" style="padding:8px">원문 불러오는 중…</div></div>' +
          "</div>";
      });
      h += "</div></section>";
    }

    // 4. 기능별 반응
    if ((iv.features || []).length) {
      h += '<section class="section" id="sec-feature"><h2>기능별 반응</h2><div class="table-wrap"><table class="feat-table"><thead><tr>' +
        "<th>기능</th><th>반응</th><th>핵심 반응</th><th>제안</th></tr></thead><tbody>";
      FEATURES.forEach(function (F) {
        var f = featOf(iv, F.key);
        if (!f) return;
        h += '<tr><td class="rowhead">' + esc(F.name) + (f.expect ? '<span class="exp">기대: ' + esc(f.expect) + "</span>" : "") + "</td>" +
          "<td>" + senti(f.sentiment) + "</td><td>" + esc(f.reaction) + '</td><td class="sugg">' + esc(f.suggestion || "") + "</td></tr>";
      });
      iv.features.forEach(function (f) {
        if (FEATURES.some(function (F) { return F.key === f.key; })) return;
        h += '<tr><td class="rowhead">' + esc(f.name || f.key) + "</td><td>" + senti(f.sentiment) + "</td><td>" + esc(f.reaction) + '</td><td class="sugg">' + esc(f.suggestion || "") + "</td></tr>";
      });
      (iv.ideas || []).forEach(function (d) {
        var F = FEATURES.filter(function (x) { return x.key === d.key; })[0];
        h += '<tr><td class="rowhead">' + esc(F ? F.name : "앱 전반·하드웨어") + '</td><td></td><td class="muted">기타 제안</td><td class="sugg">' + esc(d.text) + "</td></tr>";
      });
      h += "</tbody></table></div></section>";
    }

    // 5. 종합 평가
    var vItems = VERDICT_FIELDS.filter(function (p) { return v[p[0]]; })
      .map(function (p) { return '<div class="card"><h3>' + p[1] + "</h3><p>" + esc(v[p[0]]) + "</p></div>"; });
    if (vItems.length) h += '<section class="section" id="sec-verdict"><h2>종합 평가</h2><div class="verdict">' + vItems.join("") + "</div></section>";

    // 6. 프로필 (접기)
    if ((iv.profile || []).length) {
      var more = iv.profile.length > PROFILE_PREVIEW;
      h += '<section class="section" id="sec-profile"><h2>테스터 프로필</h2><div class="card profile-card' + (more ? " collapsed" : "") + '"><dl class="profile">';
      iv.profile.forEach(function (p, i) {
        var cls = i >= PROFILE_PREVIEW ? ' class="extra"' : "";
        h += "<dt" + cls + ">" + esc(p.label) + "</dt><dd" + cls + ">" + esc(p.text) + "</dd>";
      });
      h += "</dl>" + (more ? '<button type="button" class="more-btn" data-more>프로필 전체 보기 (' + iv.profile.length + "개 항목) ▾</button>" : "") + "</div></section>";
    }

    // 7. 설문 (인터뷰 설문 / 사전 설문)
    h += renderSurvey(iv);

    // 8. 기준선 (접기)
    if (iv.baseline) {
      h += '<section class="section" id="sec-baseline"><details class="fold"><summary><h2>기준선 (Baseline) <span class="sub">베타 결과와 비교할 항목 · 눌러서 펼치기</span></h2></summary><div class="card"><dl class="profile">';
      BASE.forEach(function (b) {
        var val = iv.baseline[b.key];
        h += "<dt>" + esc(b.name) + "</dt><dd>" + (val ? esc(val) : '<span class="muted">미확인</span>') + "</dd>";
      });
      h += "</dl></div></details></section>";
    }

    h += '<section class="section"><a class="btn" href="' + trLink(iv.id) + '">원문 전체 보기 →</a></section>';
    main.innerHTML = h;

    // interactions
    bindSurveyTabs();
    Array.prototype.forEach.call(main.querySelectorAll(".secnav button"), function (b) {
      b.addEventListener("click", function () {
        var el = document.getElementById(b.getAttribute("data-go"));
        if (!el) return;
        var d = el.querySelector("details"); if (d) d.open = true;
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: "smooth" });
      });
    });
    var mb = main.querySelector("[data-more]");
    if (mb) mb.addEventListener("click", function () {
      var c = main.querySelector(".profile-card"), open = c.classList.toggle("collapsed") === false;
      mb.textContent = open ? "접기 ▴" : "프로필 전체 보기 (" + iv.profile.length + "개 항목) ▾";
    });
    Array.prototype.forEach.call(main.querySelectorAll("[data-dl]"), function (b) {
      b.addEventListener("click", function () {
        var menu = main.querySelector(".dl-menu"); if (menu) menu.open = false;
        downloadDocx(iv, b.getAttribute("data-dl") === "full");
      });
    });

    if ((iv.quotes || []).length) {
      loadTranscript(iv.id, function (turns) {
        iv.quotes.forEach(function (q, i) {
          q = quoteObj(q);
          var pop = document.getElementById("qpop-" + i);
          if (!pop) return;
          var idx = findTurn(turns, q.find || q.text);
          if (idx < 0) { pop.innerHTML = '<div class="muted" style="font-size:13px">원문에서 해당 부분을 찾지 못했습니다.</div>'; return; }
          var t = turns[idx], prev = prevModTurn(turns, idx);
          pop.innerHTML =
            (prev ? '<div class="pop-turn mod"><b>진행자</b> <span class="turn-time">' + esc(prev.t) + "</span><p>" + hlText(prev.x, [], 160) + "</p></div>" : "") +
            '<div class="pop-turn"><b>' + esc(t.s) + '</b> <span class="turn-time">' + esc(t.t) + "</span><p>" + hlText(t.x, [q.find || ""], 260) + "</p></div>" +
            '<a class="pop-link" href="' + trLink(iv.id, t.t, q.find) + '">원문에서 보기 →</a>';
        });
      });
    }
  }

  // ---------- 설문 (인터뷰 설문 / 사전 설문) ----------
  var POST = window.POST_SURVEYS || {};
  var LEVEL_SCORE = { "매우 관심있음": 5, "관심있음": 4, "필요함": 4, "보통": 3, "관심없음": 2, "필요 없음": 2, "전혀 관심없음": 1 };
  function lvScore(l) { return LEVEL_SCORE[l] || 0; }
  function shortMenu(n) { return String(n || "").split(" (")[0].replace(/\.$/, ""); }
  function kvTable(rows) {
    return '<dl class="profile kv">' + rows.map(function (r) {
      return "<dt>" + esc(r[0]) + "</dt><dd>" + (r[1] ? esc(r[1]) : '<span class="muted">-</span>') + "</dd>";
    }).join("") + "</dl>";
  }
  function interestRows(list, compare) {
    var cmp = {};
    (compare || []).forEach(function (c) { cmp[shortMenu(c.name)] = c.level; });
    return '<div class="interest">' + (list || []).map(function (it) {
      var sc = lvScore(it.level), name = shortMenu(it.name), delta = "";
      if (compare) {
        var before = cmp[name], d = sc - lvScore(before);
        delta = before ? '<span class="int-delta ' + (d > 0 ? "up" : d < 0 ? "down" : "same") + '" title="사전 설문: ' + esc(before) + '">' +
          (d > 0 ? "▲" : d < 0 ? "▼" : "–") + "</span>" : '<span class="int-delta same">·</span>';
      }
      return '<div class="int-row' + (compare ? " with-delta" : "") + '"><span class="int-name" title="' + esc(it.name) + '">' + esc(name) + '</span><span class="int-bar">' +
        [1, 2, 3, 4, 5].map(function (n) { return '<i class="' + (n <= sc ? "on s" + sc : "") + '"></i>'; }).join("") +
        '</span><span class="int-level s' + sc + '">' + esc(it.level || "-") + "</span>" + delta + "</div>";
    }).join("") + "</div>";
  }
  function ratingBar(r) {
    var n = typeof r === "number" ? r : parseFloat(r);
    if (isNaN(n)) return esc(r || "-");
    return '<span class="rating"><b>' + (Math.round(n * 10) / 10) + '</b><span class="muted"> / 5</span><span class="rating-bar"><i style="width:' + (n / 5 * 100) + '%"></i></span></span>';
  }

  function renderPostPane(iv) {
    var P = POST[iv.id], S = SURVEYS[iv.id];
    if (!P) return '<div class="card muted">이 테스터의 인터뷰 설문 응답이 없습니다.</div>';
    return '<div class="post-tiles">' +
      '<div class="post-tile"><div class="glance-label">실제로 쓴다면 사용 의향</div>' + ratingBar(P.rating) + "</div>" +
      '<div class="post-tile"><div class="glance-label">예상 사용 빈도</div><div class="post-val">' + esc(P.frequency || "-") + "</div></div>" +
      '<div class="post-tile"><div class="glance-label">위치 포함 주행 기록 자동 전송</div><div class="post-val">' + esc(P.privacy || "-") + "</div></div>" +
      '<div class="post-tile wide"><div class="glance-label">지인에게 한 문장으로 소개한다면</div><div class="post-val">' + (P.oneLiner ? "“" + esc(P.oneLiner) + "”" : '<span class="muted">응답 없음</span>') + "</div></div>" +
      "</div>" +
      '<div class="card" style="margin-top:12px"><h3>베타에서 먼저 써보고 싶은 기능 ' +
      (S ? '<span class="sub" style="font-weight:500;font-size:12px;color:var(--text-3)">▲▼ 사전 설문 대비 관심도 변화</span>' : "") + "</h3>" +
      interestRows(P.interest, S ? S.interest : null) + "</div>" +
      '<p class="muted" style="font-size:12px;margin:8px 2px 0">인터뷰 직후 응답 · ' + esc(P.submitted) + " 제출</p>";
  }

  function renderPrePane(iv) {
    var S = SURVEYS[iv.id];
    if (!S) return '<div class="card muted">이 테스터의 사전 설문 응답이 없습니다.</div>';
    var h = '<div class="survey-grid">';
    h += '<div class="card"><h3>앱 첫인상</h3>' +
      (S.service ? '<p class="survey-service">“' + esc(S.service) + '”</p><div class="muted" style="font-size:12px;margin:-4px 0 10px">어떤 서비스를 제공하는 앱으로 보이나요?</div>' : "") +
      ((S.words || []).length ? '<div class="glance-label">첫인상 단어</div><div style="margin-bottom:12px">' + S.words.map(function (w) { return '<span class="tag">' + esc(w) + "</span>"; }).join("") + "</div>" : "") +
      '<div class="glance-label">경험해 보고 싶은 메뉴</div>' + interestRows(S.interest, null) +
      (S.reason ? '<div class="glance-label" style="margin-top:12px">이렇게 고른 이유</div><p style="margin:0;font-size:14px">' + esc(S.reason) + "</p>" : "") +
      "</div>";
    h += '<div class="card"><h3>차량·주차</h3>' + kvTable(S.basic || []) +
      '<h3 style="margin-top:16px">블랙박스</h3>' + kvTable(S.blackbox || []) +
      '<h3 style="margin-top:16px">사고·신고</h3>' + kvTable(S.incident || []) +
      (S.apps ? '<h3 style="margin-top:16px">사용 중인 차량 관련 앱</h3><p style="margin:0;font-size:14px">' + esc(S.apps) + "</p>" : "") +
      "</div></div>" +
      '<p class="muted" style="font-size:12px;margin:8px 2px 0">인터뷰 전 온라인 응답 · ' + esc(S.submitted) + " 제출</p>";
    return h;
  }

  function renderSurvey(iv) {
    return '<section class="section" id="sec-survey"><h2>설문</h2>' +
      '<div class="tabs" role="tablist">' +
      '<button type="button" role="tab" class="tab on" data-tab="post" aria-selected="true">인터뷰 설문' + (POST[iv.id] ? "" : ' <span class="tab-empty">없음</span>') + "</button>" +
      '<button type="button" role="tab" class="tab" data-tab="pre" aria-selected="false">사전 설문' + (SURVEYS[iv.id] ? "" : ' <span class="tab-empty">없음</span>') + "</button></div>" +
      '<div class="tab-pane" data-pane="post">' + renderPostPane(iv) + "</div>" +
      '<div class="tab-pane" data-pane="pre" hidden>' + renderPrePane(iv) + "</div></section>";
  }
  function bindSurveyTabs() {
    var sec = document.getElementById("sec-survey");
    if (!sec) return;
    sec.querySelector(".tabs").addEventListener("click", function (e) {
      var b = e.target.closest("[data-tab]"); if (!b) return;
      var k = b.getAttribute("data-tab");
      Array.prototype.forEach.call(sec.querySelectorAll("[data-tab]"), function (x) { var on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-selected", on); });
      Array.prototype.forEach.call(sec.querySelectorAll("[data-pane]"), function (p) { p.hidden = p.getAttribute("data-pane") !== k; });
    });
  }

  // ---------- Word 내려받기 ----------
  function clip(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n) + "…" : s; }
  var SENTI_COLOR = { pos: "12805C", mix: "B26A00", neu: "5B6478", neg: "C4322B", na: "A3AAB8" };

  function downloadDocx(iv, withTranscript) {
    if (!window.MiniDocx) { alert("내려받기 모듈을 불러오지 못했습니다."); return; }
    loadTranscript(iv.id, function (turns) {
      var v = iv.verdict || {}, B = [];
      B.push({ t: "title", text: iv.name + " 인터뷰 요약" });
      B.push({ t: "small", text: [fmtDate(iv.date, iv.time), iv.duration, iv.type + (iv.source ? " · " + iv.source : ""), iv.persona ? "유형: " + iv.persona : ""].filter(Boolean).join("  |  ") });
      if (iv.headline) B.push({ t: "p", runs: [{ text: iv.headline, b: true }] });
      if ((iv.tags || []).length) B.push({ t: "small", text: "키워드: " + iv.tags.join(", ") });
      if (iv.caveat) B.push({ t: "small", text: "※ " + iv.caveat });

      B.push({ t: "h1", text: "한눈에 보기" });
      B.push({ t: "table", widths: [1, 3], rows: [
        [{ runs: "좋았던 기능", base: { b: true }, fill: "F6F7F9" }, { runs: [{ text: (v.good || []).join(", ") || "-", color: "12805C" }] }],
        [{ runs: "쓰지 않을 기능", base: { b: true }, fill: "F6F7F9" }, { runs: [{ text: (v.bad || []).join(", ") || "-", color: "C4322B" }] }],
        [{ runs: "기능별 반응", base: { b: true }, fill: "F6F7F9" }, { runs: FEATURES.map(function (F, i) {
          var f = featOf(iv, F.key), k = f ? f.sentiment : "na";
          return { text: (i ? "   " : "") + F.name + " " + SENTI[k], color: SENTI_COLOR[k] };
        }) }]
      ] });

      if ((iv.insights || []).length) {
        B.push({ t: "h1", text: "핵심 인사이트" });
        iv.insights.forEach(function (x) { B.push({ t: "bullet", text: x }); });
      }

      if ((iv.quotes || []).length) {
        B.push({ t: "h1", text: "인상적인 발언" });
        iv.quotes.forEach(function (q) {
          q = quoteObj(q);
          if (q.topic) B.push({ t: "h2", text: q.topic });
          B.push({ t: "quote", text: "“" + q.text + "”" });
          var idx = findTurn(turns, q.find || q.text);
          if (idx >= 0) {
            var t = turns[idx], prev = prevModTurn(turns, idx);
            var ctx = [];
            if (prev) ctx.push({ text: "진행자 (" + prev.t + "): ", b: true }, { text: clip(prev.x, 160) + "\n" });
            ctx.push({ text: t.s + " (" + t.t + "): ", b: true }, { text: clip(t.x, 320) });
            B.push({ t: "small", runs: ctx });
          }
        });
      }

      if ((iv.features || []).length) {
        B.push({ t: "h1", text: "기능별 반응" });
        var rows = [["기능", "반응", "기대", "핵심 반응", "제안"]];
        FEATURES.forEach(function (F) {
          var f = featOf(iv, F.key); if (!f) return;
          rows.push([{ runs: F.name, base: { b: true } }, { runs: [{ text: SENTI[f.sentiment || "na"], b: true, color: SENTI_COLOR[f.sentiment || "na"] }] },
            f.expect || "", f.reaction || "", { runs: [{ text: f.suggestion || "", color: "1F4FD8" }] }]);
        });
        B.push({ t: "table", header: true, widths: [1.5, 0.8, 1.6, 3.4, 2.7], rows: rows });
      }

      var vf = VERDICT_FIELDS.filter(function (p) { return v[p[0]]; });
      if (vf.length) {
        B.push({ t: "h1", text: "종합 평가" });
        B.push({ t: "table", widths: [1, 3], rows: vf.map(function (p) { return [{ runs: p[1], base: { b: true }, fill: "F6F7F9" }, v[p[0]]]; }) });
      }

      if ((iv.profile || []).length) {
        B.push({ t: "h1", text: "테스터 프로필" });
        B.push({ t: "table", widths: [1, 3.5], rows: iv.profile.map(function (p) { return [{ runs: p.label, base: { b: true }, fill: "F6F7F9" }, p.text]; }) });
      }

      var S = SURVEYS[iv.id], PS = POST[iv.id];
      var LC = { 5: "1F4FD8", 4: "4A72E0", 3: "667085", 2: "98A2B3", 1: "C4322B", 0: "667085" };
      var lab = function (t) { return { runs: t, base: { b: true }, fill: "F6F7F9" }; };
      B.push({ t: "h1", text: "설문" });
      B.push({ t: "h2", text: "인터뷰 설문 (인터뷰 직후)" });
      if (!PS) B.push({ t: "small", text: "이 테스터의 인터뷰 설문 응답이 없습니다." });
      else {
        B.push({ t: "table", widths: [1.4, 3], rows: [
          [lab("사용 의향"), (typeof PS.rating === "number" ? PS.rating + " / 5" : (PS.rating || "-"))],
          [lab("예상 사용 빈도"), PS.frequency || "-"],
          [lab("위치 포함 주행 기록 자동 전송"), PS.privacy || "-"],
          [lab("지인에게 한 문장 소개"), PS.oneLiner || "-"]
        ] });
        var preMap = {};
        (S ? S.interest : []).forEach(function (c) { preMap[shortMenu(c.name)] = c.level; });
        B.push({ t: "table", header: true, widths: [2.4, 1.3, 1.3, 0.6], rows: [["베타에서 먼저 써보고 싶은 기능", "인터뷰 설문", "사전 설문", "변화"]].concat((PS.interest || []).map(function (it) {
          var n = shortMenu(it.name), a = lvScore(it.level), bL = preMap[n], b = lvScore(bL), d = bL ? a - b : null;
          return [n, { runs: [{ text: it.level || "-", color: LC[a] }] }, { runs: [{ text: bL || "-", color: LC[b] }] },
            { runs: [{ text: d == null ? "" : d > 0 ? "▲" : d < 0 ? "▼" : "–", color: d > 0 ? "12805C" : d < 0 ? "C4322B" : "98A2B3", b: true }] }];
        })) });
        B.push({ t: "small", text: "인터뷰 직후 응답 · " + PS.submitted + " 제출" });
      }
      B.push({ t: "h2", text: "사전 설문 (인터뷰 전)" });
      if (!S) B.push({ t: "small", text: "이 테스터의 사전 설문 응답이 없습니다." });
      else {
        B.push({ t: "table", widths: [1.3, 3], rows: [
          [lab("어떤 앱으로 보이나요"), S.service || "-"],
          [lab("첫인상 단어"), (S.words || []).join(", ") || "-"],
          [lab("선택 이유"), S.reason || "-"]
        ] });
        B.push({ t: "table", header: true, widths: [3, 1.3], rows: [["경험해 보고 싶은 메뉴", "관심도"]].concat((S.interest || []).map(function (it) {
          var k = lvScore(it.level); return [shortMenu(it.name), { runs: [{ text: it.level || "-", b: k >= 4, color: LC[k] }] }];
        })) });
        B.push({ t: "table", widths: [1.3, 3], rows: [].concat(S.basic || [], S.blackbox || [], S.incident || [], S.apps ? [["사용 중인 차량 관련 앱", S.apps]] : [])
          .map(function (r) { return [lab(r[0]), r[1] || "-"]; }) });
        B.push({ t: "small", text: "인터뷰 전 온라인 응답 · " + S.submitted + " 제출" });
      }

      if (iv.baseline) {
        B.push({ t: "h1", text: "기준선 (Baseline)" });
        B.push({ t: "table", widths: [1.3, 3], rows: BASE.map(function (b) { return [{ runs: b.name, base: { b: true }, fill: "F6F7F9" }, iv.baseline[b.key] || "미확인"]; }) });
      }

      if (withTranscript && turns) {
        B.push({ t: "pagebreak" });
        B.push({ t: "h1", text: "부록 · 인터뷰 원문" });
        B.push({ t: "small", text: "녹취 자동 변환본입니다. 인식 오류가 있을 수 있고, 진행자는 '진행자', 그 외 실명은 성+OO로 표기했습니다." });
        turns.forEach(function (t) {
          if (t.s === SEC) { B.push({ t: "h2", text: t.x }); return; }
          B.push({ t: "p", runs: [{ text: (t.s || "-") + "  ", b: true, color: t.s === MOD ? "667085" : "1F4FD8" }, { text: t.t, color: "98A2B3", size: 17 }, { text: "\n" + t.x, color: t.s === MOD ? "4A5468" : "1D2433" }] });
        });
      }

      B.push({ t: "small", text: "FINE Alaseo 베타테스트 사전 인터뷰 · 비식별 처리본 · 내려받은 날 " + new Date().toISOString().slice(0, 10) });

      var blob = window.MiniDocx.build(B);
      var fname = "FINE_Alaseo_사전인터뷰_" + iv.date.replace(/-/g, "") + "_" + iv.name.replace(/[\\/:*?"<>|()\s]/g, "") + (withTranscript ? "_요약+원문" : "_요약") + ".docx";
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = fname;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });
  }

  // ---------- transcript ----------
  function roleOf(name, iv) {
    if (name === MOD) return "mod";
    if (name === iv.name || name === iv.speaker) return "tester";
    return "other";
  }

  // ---------- transcript editing (편집 모드) ----------
  // 편집은 관리자 비밀번호 확인 후에만 열립니다(비밀번호 원문은 저장하지 않고 SHA-256 값만 비교).
  // 고친 원문은 이 브라우저(localStorage)에만 임시 저장되고, '수정본 내보내기' 파일을 받아 반영합니다.
  var EDIT_HASH = "8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918";
  var EDIT_KEY = "fineTrEdits.v1";
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} }
  function editUnlocked() { return ssGet("fineEditOk") === "1"; }
  function editOn() { return editUnlocked() && ssGet("fineEditOn") === "1"; }
  function loadEdits() { try { return JSON.parse(localStorage.getItem(EDIT_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function saveEdits(all) { try { localStorage.setItem(EDIT_KEY, JSON.stringify(all)); return true; } catch (e) { return false; } }
  function editCount(rec) {
    if (!rec) return 0;
    var n = rec.del || 0;
    (rec.turns || []).forEach(function (x) { if (x._e || x._n) n++; });
    return n;
  }
  function sha256hex(s) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    });
  }
  function askEditPassword(done) {
    var wrap = document.createElement("div");
    wrap.className = "ed-modal";
    wrap.innerHTML = '<form class="ed-modal-box"><h3>원문 편집</h3><p class="muted">편집용 비밀번호를 입력해 주세요.</p>' +
      '<input type="password" class="tr-search" autocomplete="off" placeholder="비밀번호">' +
      '<div class="ed-err"></div><div class="ed-actions"><button type="submit" class="btn primary">확인</button><button type="button" class="btn ed-x">취소</button></div></form>';
    document.body.appendChild(wrap);
    var inp = wrap.querySelector("input"), err = wrap.querySelector(".ed-err");
    function close() { wrap.remove(); }
    wrap.querySelector(".ed-x").onclick = close;
    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    wrap.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      sha256hex(inp.value || "").then(function (h) {
        if (h === EDIT_HASH) { ssSet("fineEditOk", "1"); close(); done(); }
        else { err.textContent = "비밀번호가 맞지 않습니다."; inp.select(); }
      }).catch(function () { err.textContent = "이 브라우저에서는 확인할 수 없습니다(https 필요)."; });
    });
    inp.focus();
  }
  function exportEdits() {
    var all = loadEdits(), ids = Object.keys(all).filter(function (k) { return editCount(all[k]) > 0; });
    if (!ids.length) { alert("내보낼 수정 내용이 없습니다."); return; }
    var out = { format: "fine-transcript-edits", version: 1, exported: new Date().toISOString(), interviews: {} };
    ids.forEach(function (id) { out.interviews[id] = { name: all[id].name, edits: editCount(all[id]), del: all[id].del || 0, turns: all[id].turns }; });
    var d = new Date(), stamp = d.getFullYear() + ("0" + (d.getMonth() + 1)).slice(-2) + ("0" + d.getDate()).slice(-2) + "_" + ("0" + d.getHours()).slice(-2) + ("0" + d.getMinutes()).slice(-2);
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: "application/json" }));
    a.download = "원문수정본_" + stamp + ".json";
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // 괄호 안 짧은 말 = 발화 중간에 상대방이 한 맞장구·대답(원문 정리 규칙)
  function asideMark(html) {
    return html.replace(/\(([^()<>]{1,40})\)/g, '<span class="tr-aside" title="상대방이 한 말">($1)</span>');
  }

  function renderTranscript(iv, params) {
    var at = params.at || "", hl = params.hl || "";
    var EDIT = editOn();
    main.innerHTML =
      '<section class="card hero"><div class="detail-head"><div>' +
      '<div class="eyebrow">인터뷰 원문</div><h1>' + esc(iv.name) + " " + typeBadge(iv) + "</h1>" +
      '<div class="meta-row"><span><b>일시</b> ' + esc(fmtDate(iv.date, iv.time)) + "</span>" +
      (iv.duration ? "<span><b>소요</b> " + esc(iv.duration) + "</span>" : "") + "</div>" +
      '<p class="muted" style="margin:0;font-size:13px">녹취를 정리한 원문입니다. 괄호 안의 짧은 말(<span class="tr-aside">(네)</span>)은 발화 중간에 상대방이 한 맞장구·대답입니다. 진행자는 \'진행자\', 그 외 실명은 성+OO로 표기했습니다.</p></div>' +
      '<div class="ed-head-btns"><button class="btn" id="edToggle">' + (EDIT ? "편집 끝내기" : "✎ 원문 편집") + '</button>' +
      '<a class="btn" href="#/i/' + esc(iv.id) + '">← 요약으로</a></div></div></section>' +
      (EDIT ? '<div class="ed-bar" id="edBar"></div>' : "") +
      '<div class="tr-toolbar"><input class="tr-search" id="trSearch" type="search" placeholder="이 원문에서 검색 (예: 문콕, 과실, 가치봄)">' +
      '<div class="tr-filter" id="trFilter"></div><span class="tr-count" id="trCount"></span></div>' +
      '<div class="turns' + (EDIT ? " editing-mode" : "") + '" id="turns"><div class="loading">원문을 불러오는 중…</div></div>';

    document.getElementById("edToggle").addEventListener("click", function () {
      if (EDIT) { ssSet("fineEditOn", null); renderTranscript(iv, params); return; }
      function on() { ssSet("fineEditOn", "1"); renderTranscript(iv, params); }
      if (editUnlocked()) on(); else askEditPassword(on);
    });

    loadTranscript(iv.id, function (turns) {
      var box = document.getElementById("turns");
      if (!box) return;
      if (!turns) { box.innerHTML = '<div class="empty">원문 파일이 아직 없습니다.</div>'; return; }

      var all = EDIT ? loadEdits() : null;
      var rec = EDIT ? (all[iv.id] || null) : null;
      var work = EDIT ? (rec ? rec.turns : JSON.parse(JSON.stringify(turns))) : turns;
      var editing = -1;

      function persist() {
        all = loadEdits();
        if (!rec) rec = { name: iv.name, turns: work, del: 0 };
        rec.turns = work; rec.updated = new Date().toISOString();
        if (editCount(rec) > 0) all[iv.id] = rec; else delete all[iv.id];
        if (!saveEdits(all)) alert("브라우저 저장 공간에 저장하지 못했습니다. '수정본 내보내기'로 파일을 먼저 받아 두세요.");
        drawBar();
      }
      function drawBar() {
        var bar = document.getElementById("edBar"); if (!bar) return;
        var allE = loadEdits(), n = editCount(allE[iv.id]), others = 0;
        Object.keys(allE).forEach(function (k) { if (k !== iv.id && editCount(allE[k]) > 0) others++; });
        bar.innerHTML = '<div><b>편집 모드</b> · 발화를 누르면 고칠 수 있습니다. 이 인터뷰 수정 <b>' + n + "곳</b>" +
          (others ? " · 다른 인터뷰 " + others + "건에도 수정이 있습니다" : "") +
          '<div class="muted" style="font-size:12.5px">고친 내용은 이 브라우저에만 임시 저장됩니다. 다 고치면 \'수정본 내보내기\'로 파일을 받아 전달해 주세요(모든 인터뷰의 수정이 한 파일에 담깁니다).</div></div>' +
          '<div class="ed-actions"><button class="btn primary" id="edExport">수정본 내보내기</button>' +
          (n ? '<button class="btn" id="edReset">이 인터뷰 되돌리기</button>' : "") + "</div>";
        document.getElementById("edExport").onclick = exportEdits;
        var r = document.getElementById("edReset");
        if (r) r.onclick = function () {
          if (!confirm(iv.name + " 원문의 수정 " + n + "곳을 모두 지우고 원래대로 되돌릴까요?")) return;
          var a2 = loadEdits(); delete a2[iv.id]; saveEdits(a2);
          rec = null; work = JSON.parse(JSON.stringify(turns)); editing = -1; drawBar(); draw();
        };
      }

      var speakers = [];
      turns.forEach(function (t) { if (t.s && t.s !== SEC && speakers.indexOf(t.s) < 0) speakers.push(t.s); });
      var activeSp = "";
      document.getElementById("trFilter").innerHTML = ['<button class="on" data-sp="">전체</button>']
        .concat(speakers.map(function (s) { return '<button data-sp="' + esc(s) + '">' + esc(s) + "</button>"; })).join("");

      function editorHtml(t, i) {
        var opts = speakers.concat([SEC]);
        if (t.s && opts.indexOf(t.s) < 0) opts.unshift(t.s);
        return '<div class="turn ed-open" data-i="' + i + '"><div class="turn-who">' +
          '<select class="ed-sp">' + opts.map(function (s) { return '<option' + (s === t.s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("") + "</select>" +
          '<input class="ed-time" value="' + esc(t.t || "") + '" placeholder="00:00"></div>' +
          '<div><textarea class="ed-text" rows="' + Math.min(14, Math.max(3, Math.ceil((t.x || "").length / 55) + 1)) + '">' + esc(t.x || "") + "</textarea>" +
          '<div class="ed-actions"><button class="btn primary" data-act="save">저장</button><button class="btn" data-act="cancel">취소</button>' +
          '<span class="ed-sep"></span><button class="btn" data-act="add">아래에 발화 추가</button><button class="btn ed-danger" data-act="del">이 발화 삭제</button></div></div></div>';
      }

      function draw() {
        var q = (document.getElementById("trSearch").value || "").trim();
        var nq = norm(q);
        var shown = 0, hits = 0, html = "";
        work.forEach(function (t, i) {
          if (EDIT && i === editing) { shown++; html += editorHtml(t, i); return; }
          var visible = (!activeSp || t.s === activeSp);
          if (nq) {
            var c = norm(t.x).split(nq).length - 1;
            if (!c) visible = false; else hits += c;
          }
          if (visible) shown++;
          var mark = EDIT && (t._e || t._n) ? " edited" : "";
          if (t.s === SEC) {
            html += '<div class="turn-sec' + mark + ((nq || activeSp) ? " hide" : "") + '" data-i="' + i + '">' + esc(t.x) + "</div>";
            return;
          }
          var focus = at && t.t === at && !nq;
          html += '<div class="turn ' + roleOf(t.s, iv) + mark + (visible ? "" : " hide") + (focus ? " focus" : "") + '" data-i="' + i + '"><div class="turn-who">' + esc(t.s || "-") +
            '<span class="turn-time">' + esc(t.t) + '</span></div><div class="turn-text">' + asideMark(hlText(t.x, nq ? [q] : (focus && hl ? [hl] : []))) + "</div></div>";
        });
        box.innerHTML = html;
        document.getElementById("trCount").textContent = nq ? "검색 결과 " + hits + "건 · 발화 " + shown + "개" : "발화 " + shown + "개";
        var ta = box.querySelector(".ed-text");
        if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
      }

      if (EDIT) {
        box.addEventListener("click", function (e) {
          var row = e.target.closest("[data-i]"); if (!row) return;
          var i = +row.getAttribute("data-i");
          var act = e.target.closest("[data-act]");
          if (act) {
            var a = act.getAttribute("data-act"), t = work[i];
            if (a === "save") {
              var ns = row.querySelector(".ed-sp").value, nt = row.querySelector(".ed-time").value.trim(), nx = row.querySelector(".ed-text").value.replace(/\s+$/, "");
              if (ns !== t.s || nt !== (t.t || "") || nx !== t.x) { t.s = ns; t.t = nt; t.x = nx; if (!t._n) t._e = 1; persist(); }
              editing = -1; draw();
            } else if (a === "cancel") {
              if (t._n && !t.x) { work.splice(i, 1); persist(); }
              editing = -1; draw();
            } else if (a === "add") {
              work.splice(i + 1, 0, { s: t.s === MOD ? (iv.name || "") : MOD, t: "", x: "", _n: 1 });
              editing = i + 1; draw();
            } else if (a === "del") {
              if (!confirm("이 발화를 삭제할까요?")) return;
              var wasNew = t._n; work.splice(i, 1);
              if (!wasNew) { if (!rec) rec = { name: iv.name, turns: work, del: 0 }; rec.del = (rec.del || 0) + 1; }
              persist(); editing = -1; draw();
            }
            return;
          }
          if (row.classList.contains("ed-open")) return;
          if (editing >= 0) {
            var open = box.querySelector(".ed-open");
            if (open && open.querySelector(".ed-text").value.replace(/\s+$/, "") !== work[editing].x && !confirm("고치던 내용을 저장하지 않고 다른 발화로 넘어갈까요?")) return;
          }
          editing = i; draw();
        });
        box.addEventListener("keydown", function (e) {
          if (e.target.classList.contains("ed-text") && e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault(); var b = box.querySelector('[data-act="save"]'); if (b) b.click();
          } else if (e.key === "Escape" && editing >= 0) { var c = box.querySelector('[data-act="cancel"]'); if (c) c.click(); }
        });
        drawBar();
      }

      document.getElementById("trSearch").addEventListener("input", draw);
      document.getElementById("trFilter").addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b) return;
        activeSp = b.getAttribute("data-sp");
        Array.prototype.forEach.call(this.querySelectorAll("button"), function (x) { x.classList.toggle("on", x === b); });
        draw();
      });
      draw();
      if (at) {
        var el = box.querySelector(".turn.focus");
        if (el) setTimeout(function () { el.scrollIntoView({ block: "center" }); }, 30);
      }
    });
  }

  // ---------- global search ----------
  var STOP = ["관련", "관한", "관련된", "대한", "대해", "대해서", "내용", "정보", "알려줘", "보여줘", "찾아줘", "정리", "정리해줘", "어떤", "뭐", "무엇", "있어", "있나", "있는", "부분", "쪽", "것", "거", "좀", "전체", "모든", "모두", "인터뷰"];
  var INTENTS = {
    idea: ["아이디어", "제안", "개선", "개선점", "요청", "바라는", "원하는", "희망", "추가", "바람", "니즈"],
    pain: ["불편", "불편함", "불편한", "불만", "문제", "아쉬운", "아쉬움", "아쉬웠던", "단점", "어려움", "어려운", "페인포인트"],
    pos: ["좋은", "좋았던", "긍정", "긍정적", "장점", "칭찬", "만족", "호평"],
    neg: ["부정", "부정적", "싫은", "불필요", "필요없는", "안쓸", "혹평"],
    quote: ["발언", "인용", "말한", "멘트"]
  };
  var IDEA_MARK = ["좋겠", "했으면", "넣어", "있으면", "바꿔", "해주면", "줬으면", "넣었으면", "하면 어때", "추가", "차라리", "필터", "옵션", "선택권"];
  var PAIN_MARK = ["불편", "귀찮", "답답", "어렵", "짜증", "아쉬", "헷갈"];
  var JOSA = /(으로|에서|에게|하고|이랑|까지|부터|은|는|이|가|을|를|의|에|도|로|와|과)$/;

  function parseQuery(q) {
    var nq = norm(q), feats = [], used = [], viaCore = {}, hit = {};
    FEATURES.forEach(function (F) {
      var co = featCore(F.key), al = featAliases(F.key), i;
      for (i = 0; i < co.length; i++) if (nq.indexOf(norm(co[i])) >= 0) { feats.push(F.key); used.push(norm(co[i])); viaCore[F.key] = true; hit[F.key] = co[i]; return; }
      for (i = 0; i < al.length; i++) if (nq.indexOf(norm(al[i])) >= 0) { feats.push(F.key); used.push(norm(al[i])); hit[F.key] = al[i]; return; }
    });
    var intents = {}, kws = [];
    q.split(/[\s,·/]+/).forEach(function (tok) {
      if (!tok) return;
      var t = tok.length > 2 ? tok.replace(JOSA, "") : tok;
      var nt = norm(t);
      if (!nt) return;
      for (var k in INTENTS) if (INTENTS[k].indexOf(nt) >= 0 || INTENTS[k].indexOf(norm(tok)) >= 0) { intents[k] = true; return; }
      if (STOP.indexOf(nt) >= 0 || STOP.indexOf(norm(tok)) >= 0) return;
      if (used.some(function (u) { return u.indexOf(nt) >= 0 || nt.indexOf(u) >= 0; })) return;
      kws.push(t);
    });
    return { features: feats, intents: intents, keywords: kws, viaCore: viaCore, hit: hit };
  }

  function buildRecords() {
    var recs = [];
    IV.forEach(function (iv) {
      (iv.features || []).forEach(function (f) {
        recs.push({ iv: iv, kind: "feature", fkey: f.key, label: featName(f.key), sentiment: f.sentiment, text: f.reaction, sugg: f.suggestion || "", expect: f.expect || "" });
      });
      (iv.profile || []).forEach(function (p) { recs.push({ iv: iv, kind: "profile", label: "프로필 · " + p.label, text: p.text }); });
      (iv.insights || []).forEach(function (x) { recs.push({ iv: iv, kind: "insight", label: "분석", text: x }); });
      (iv.quotes || []).forEach(function (q) { q = quoteObj(q); recs.push({ iv: iv, kind: "quote", label: "발언 · " + (q.topic || ""), text: "“" + q.text + "”", find: q.find }); });
      var v = iv.verdict || {};
      [["substitute", "대체 가능 여부"], ["retention", "계속 쓸 조건"], ["privacy", "위치·주행 기록 수집"], ["change", "써본 뒤 인상"], ["questions", "궁금해한 점"]].forEach(function (p) {
        if (v[p[0]]) recs.push({ iv: iv, kind: "verdict", label: "종합 평가 · " + p[1], text: v[p[0]] });
      });
    });
    (OV.conclusions || []).forEach(function (c) { recs.push({ iv: null, kind: "overview", label: "핵심 결론", text: c.title + " — " + c.detail }); });
    var VV = window.VERDICTS || {};
    Object.keys(VV).forEach(function (k) { recs.push({ iv: null, kind: "overview", label: "판정 · " + featName(k) + " (" + BADGE[VV[k].badge] + ")", text: VV[k].line + " — " + VV[k].why }); });
    (OV.findings || []).forEach(function (f) { recs.push({ iv: null, kind: "overview", label: "핵심 발견", text: f.title + " — " + f.body }); });
    (OV.opportunities || []).forEach(function (x) { recs.push({ iv: null, kind: "opportunity", label: "기획 반영 후보", text: oppText(x) }); });
    (OV.betaChecks || []).forEach(function (x) { recs.push({ iv: null, kind: "betacheck", label: "베타에서 확인할 것", text: x }); });
    return recs;
  }

  function scoreRecord(r, P) {
    var hay = norm([r.label, r.text, r.sugg, r.expect].join(" "));
    var s = 0, I = P.intents, hasF = P.features.length > 0, hasK = P.keywords.length > 0;
    if (hasF) {
      if (r.kind === "feature" && P.features.indexOf(r.fkey) >= 0) s += 6;
      else {
        var aliasHit = P.features.some(function (k) { return featAliases(k).some(function (a) { return hay.indexOf(norm(a)) >= 0; }); });
        if (!aliasHit) return 0;
        s += 2;
      }
    }
    var kHits = 0;
    P.keywords.forEach(function (k) { if (hay.indexOf(norm(k)) >= 0) kHits++; });
    if (hasK) {
      if (!hasF && !kHits) return 0;
      s += kHits * 3;
    }
    if (!hasF && !hasK) s = 1; // intent-only query
    if (I.idea) {
      if (r.kind === "feature") { if (!r.sugg) return 0; s += 2; }
      else if (r.kind === "opportunity" || r.kind === "insight") s += 1;
      else if (r.kind === "profile" || r.kind === "verdict") s -= 2;
      else if (r.kind === "quote" && !hasF) return 0;
    }
    if (I.pain) {
      if (r.kind === "feature") { if (r.sentiment === "pos") return 0; s += (r.sentiment === "neg" ? 2 : 1); }
      else if (/불편|귀찮|답답|어렵|아쉬|문제|헷갈/.test(r.text)) s += 2;
    }
    if (I.pos) { if (r.kind === "feature") { if (r.sentiment !== "pos") return 0; s += 2; } else if (r.kind !== "verdict" && r.kind !== "overview") s -= 1; }
    if (I.neg) { if (r.kind === "feature") { if (r.sentiment !== "neg") return 0; s += 2; } else if (r.kind !== "verdict" && r.kind !== "overview") s -= 1; }
    if (I.quote) { if (r.kind === "quote") s += 4; else s -= 2; }
    return s > 0 ? s : 0;
  }

  function searchTranscripts(P) {
    var res = [], hasF = P.features.length > 0, hasK = P.keywords.length > 0;
    if (!hasF && !hasK) return res;
    var TOPIC_SPAN = 6; // 진행자가 기능 이름을 꺼낸 뒤 이어지는 테스터 발화 수
    // 기능 이름(core)으로 찾은 경우: 진행자 질문의 주제를 따라감. 관련어(번호판·과태료 등)로 찾은 경우: 그 단어가 직접 나온 발화만.
    var coreKeys = P.features.filter(function (k) { return P.viaCore[k]; });
    var litKeys = P.features.filter(function (k) { return !P.viaCore[k]; });
    var coreNames = [], coreAll = [], otherCore = [];
    coreKeys.forEach(function (k) { coreNames = coreNames.concat(featCore(k).map(norm)); coreAll = coreAll.concat(featAliases(k).map(norm).filter(function (a) { return a.length >= 3; })); });
    FEATURES.forEach(function (F) { if (coreKeys.indexOf(F.key) < 0) otherCore = otherCore.concat(featCore(F.key).map(norm)); });
    IV.forEach(function (iv) {
      var turns = TRANSCRIPTS[iv.id];
      if (!turns) return;
      var topicLeft = 0;
      turns.forEach(function (t, i) {
        var nx = norm(t.x);
        if (t.s === MOD) {
          if (coreKeys.length) {
            if (coreNames.some(function (a) { return nx.indexOf(a) >= 0; })) topicLeft = TOPIC_SPAN;
            else if (otherCore.some(function (a) { return nx.indexOf(a) >= 0; })) topicLeft = 0;
          }
          return;
        }
        var inTopic = topicLeft > 0;
        if (topicLeft > 0) topicLeft--;
        if (t.s === SEC || nx.length < 12) return;
        var prev = prevModTurn(turns, i);
        var s = 0;
        if (coreKeys.length) {
          var inX = coreAll.some(function (a) { return nx.indexOf(a) >= 0; });
          if (!inX && !inTopic) return;
          s += inX ? 3 : 2;
        }
        if (litKeys.length) {
          var lit = litKeys.every(function (k) { return nx.indexOf(norm(P.hit[k])) >= 0; });
          if (!lit) return;
          s += 3;
        }
        if (hasK) {
          var kh = 0;
          P.keywords.forEach(function (k) { if (nx.indexOf(norm(k)) >= 0) kh++; });
          if (!hasF && !kh) return;
          s += kh * 3;
          if (!hasF && P.keywords.length > 1 && kh === P.keywords.length) s += 2;
        }
        if (P.intents.idea) { if (IDEA_MARK.some(function (m) { return t.x.indexOf(m) >= 0; })) s += 3; else return; }
        if (P.intents.pain) { if (PAIN_MARK.some(function (m) { return t.x.indexOf(m) >= 0; })) s += 3; else return; }
        if (s > 0) res.push({ iv: iv, turn: t, prev: prev, score: s, idx: i });
      });
    });
    res.sort(function (a, b) { return b.score - a.score || (a.iv.id < b.iv.id ? -1 : 1) || a.idx - b.idx; });
    return res;
  }

  function renderSearch(q) {
    document.getElementById("gSearch").value = q;
    var P = parseQuery(q);
    var terms = P.keywords.slice();
    P.features.forEach(function (k) { terms = terms.concat(featAliases(k)); });

    var chips = [];
    P.features.forEach(function (k) { chips.push('<span class="qchip feat">기능 · ' + esc(featName(k)) + "</span>"); });
    var INAME = { idea: "아이디어·제안", pain: "불편·문제", pos: "긍정 반응", neg: "부정 반응", quote: "발언" };
    Object.keys(P.intents).forEach(function (k) { chips.push('<span class="qchip intent">' + INAME[k] + "</span>"); });
    P.keywords.forEach(function (k) { chips.push('<span class="qchip">' + esc(k) + "</span>"); });

    var h = '<section class="card hero"><div class="eyebrow">검색</div><h1>“' + esc(q) + '”</h1>' +
      (chips.length ? '<div class="qchips"><span class="muted" style="font-size:12px;margin-right:4px">이렇게 찾았어요</span>' + chips.join("") + "</div>" : "") +
      "</section>";

    if (!P.features.length && !P.keywords.length && !Object.keys(P.intents).length) {
      main.innerHTML = h + '<div class="empty">검색어를 조금 더 구체적으로 입력해 주세요. (예: 주행일지 관련 아이디어, 가치봄 불편, 번호판)</div>';
      return;
    }

    var recs = buildRecords().map(function (r) { r.score = scoreRecord(r, P); return r; })
      .filter(function (r) { return r.score > 0; })
      .sort(function (a, b) { return b.score - a.score; });

    h += '<section class="section"><h2>요약·분석에서 찾은 내용 <span class="sub">' + recs.length + "건</span></h2>";
    if (!recs.length) h += '<div class="card muted">요약·분석에서 일치하는 내용이 없습니다.</div>';
    else {
      h += '<div class="results">';
      recs.slice(0, 60).forEach(function (r) {
        var who = r.iv ? '<a class="r-who" href="#/i/' + esc(r.iv.id) + '">' + esc(r.iv.name) + "</a>" + typeBadge(r.iv) : '<a class="r-who" href="#/">전체 요약 분석</a>';
        var body;
        if (r.kind === "feature") {
          var showSugg = P.intents.idea && r.sugg;
          body = (showSugg ? '<p class="r-main sugg">제안 · ' + hlText(r.sugg, terms) + "</p>" : "") +
            '<p class="' + (showSugg ? "r-sub" : "r-main") + '">' + hlText(r.text, terms) + "</p>" +
            (!showSugg && r.sugg ? '<p class="r-sub sugg">제안 · ' + hlText(r.sugg, terms) + "</p>" : "");
        } else {
          body = '<p class="r-main">' + hlText(r.text, terms) + "</p>";
        }
        var link = r.kind === "quote" && r.find ? ' <a class="r-link" href="' + trLink(r.iv.id, "", "") + '" data-find="' + esc(r.find) + '" data-iv="' + esc(r.iv.id) + '">원문 →</a>' : "";
        h += '<div class="result"><div class="r-head">' + who + '<span class="r-label">' + esc(r.label) + "</span>" +
          (r.kind === "feature" ? senti(r.sentiment) : "") + link + "</div>" + body + "</div>";
      });
      h += "</div>";
    }
    h += "</section>";
    h += '<section class="section" id="trResults"><h2>원문에서 찾은 발화</h2><div class="card loading">원문을 검색하는 중…</div></section>';
    main.innerHTML = h;

    // quote links → jump to exact turn
    Array.prototype.forEach.call(main.querySelectorAll(".r-link[data-find]"), function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var id = a.getAttribute("data-iv"), find = a.getAttribute("data-find");
        loadTranscript(id, function (turns) {
          var i = findTurn(turns, find);
          location.hash = trLink(id, i >= 0 ? turns[i].t : "", find).slice(1);
        });
      });
    });

    loadAllTranscripts(function () {
      var box = document.getElementById("trResults");
      if (!box) return;
      var res = searchTranscripts(P);
      var hh = '<h2>원문에서 찾은 발화 <span class="sub">' + res.length + "건" + (res.length > 40 ? " · 관련도 높은 40건 표시" : "") + "</span></h2>";
      if (!res.length) hh += '<div class="card muted">원문에서 일치하는 발화가 없습니다.</div>';
      else {
        hh += '<div class="results">';
        res.slice(0, 40).forEach(function (r) {
          hh += '<div class="result tr"><div class="r-head"><a class="r-who" href="#/i/' + esc(r.iv.id) + '">' + esc(r.iv.name) + "</a>" + typeBadge(r.iv) +
            '<span class="r-label">' + esc(r.turn.t) + '</span><a class="r-link" href="' + trLink(r.iv.id, r.turn.t, P.keywords[0] || "") + '">원문에서 보기 →</a></div>' +
            (r.prev ? '<p class="r-q"><b>진행자</b> ' + hlText(r.prev.x, terms, 110) + "</p>" : "") +
            '<p class="r-main">' + hlText(r.turn.x, terms, 280) + "</p></div>";
        });
        hh += "</div>";
      }
      box.innerHTML = hh;
    });
  }

  // ---------- router ----------
  function parseHash() {
    var raw = location.hash.replace(/^#/, "") || "/";
    var qi = raw.indexOf("?"), path = qi >= 0 ? raw.slice(0, qi) : raw, params = {};
    if (qi >= 0) raw.slice(qi + 1).split("&").forEach(function (kv) {
      var p = kv.split("="); if (p[0]) params[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || "").replace(/\+/g, " "));
    });
    return { path: path, params: params };
  }
  // ---------- 기능별 상세 페이지 (#/f/<key>) ----------
  function typeOfIv(id) {
    var T = (OV.userTypes || []);
    for (var i = 0; i < T.length; i++) if ((T[i].members || []).indexOf(id) >= 0) return T[i].name;
    return "";
  }
  function featQuote(iv, key) {
    var terms = featCore(key).concat(featAliases(key)).map(norm).filter(function (t) { return t.length >= 2; });
    var qs = (iv.quotes || []).map(quoteObj).filter(function (q) {
      var head = norm(String(q.topic || "").split("·")[0]);
      return head && terms.some(function (t) { return head.indexOf(t) >= 0 || t.indexOf(head) >= 0; });
    });
    return qs[0] || null;
  }
  function surveyDist(list, key) {
    var MAP = window.SURVEY_MENU_MAP || {}, POSTS = window.POST_SURVEYS || {}, PRES = window.SURVEYS || {};
    var menus = Object.keys(MAP).filter(function (m) { return (MAP[m] || []).indexOf(key) >= 0; });
    return menus.map(function (m) {
      var pre = {}, post = {}, np = 0, nq = 0, sp = 0, sq = 0, up = [], down = [];
      LEVELS.forEach(function (l) { pre[l] = 0; post[l] = 0; });
      list.forEach(function (iv) {
        var P = POSTS[iv.id]; if (!P) return;
        var a = null, b = null;
        (P.interest || []).forEach(function (it) { if (shortMenu(it.name) === m) a = it.level; });
        (PRES[iv.id] ? PRES[iv.id].interest : []).forEach(function (it) { if (shortMenu(it.name) === m) b = it.level; });
        var LA = { "필요함": "관심있음", "필요 없음": "관심없음" }; a = LA[a] || a; b = LA[b] || b;
        if (a && post[a] != null) { post[a]++; nq++; sq += lvScore(a); }
        if (b && pre[b] != null) { pre[b]++; np++; sp += lvScore(b); }
        if (a && b) { if (lvScore(a) > lvScore(b)) up.push(iv.name); else if (lvScore(a) < lvScore(b)) down.push(iv.name); }
      });
      return { menu: m, pre: pre, post: post, np: np, nq: nq, preAvg: np ? sp / np : null, postAvg: nq ? sq / nq : null, up: up, down: down };
    }).filter(function (d) { return d.nq; });
  }
  function distBar(counts, n) {
    var cols = ["#173aa6", "#3b6cf0", "#9db6f7", "#c9ced8", "#a3aab8"];
    return '<div class="fp-dist">' + LEVELS.map(function (l, i) {
      return counts[l] ? '<div style="width:' + (counts[l] / n * 100) + "%;background:" + cols[i] + '" title="' + esc(l) + " " + counts[l] + '명">' + counts[l] + "</div>" : "";
    }).join("") + "</div>";
  }
  function r1(x) { return (Math.round(x * 10) / 10).toFixed(1); }

  function renderFeature(key) {
    var F = null; FEATURES.forEach(function (x) { if (x.key === key) F = x; });
    if (!F) { main.innerHTML = '<div class="empty">해당 기능을 찾을 수 없습니다. <a href="#/?tab=features" style="color:var(--brand)">기능별 분석으로</a></div>'; return; }
    var V = (window.VERDICTS || {})[key] || {}, C = (window.FEATURE_PAGES || {})[key] || {};
    var list = ovList(), all = sorted(), byIv = {};
    list.forEach(function (iv) { byIv[iv.id] = iv; });
    var mains = list.filter(function (i) { return i.type !== "리허설"; });
    var cnt = { pos: 0, mix: 0, neu: 0, neg: 0, na: 0 };
    list.forEach(function (iv) { var f = featOf(iv, key); cnt[f ? f.sentiment || "na" : "na"]++; });
    var mainPos = mains.filter(function (iv) { var f = featOf(iv, key); return f && f.sentiment === "pos"; }).length;
    var mainAns = mains.filter(function (iv) { var f = featOf(iv, key); return f && f.sentiment && f.sentiment !== "na"; }).length;
    var SD = surveyDist(list, key);
    var opps = (OV.opportunities || []).filter(function (x) { return typeof x !== "string" && x.key === key; }).map(oppText);
    var tips = [];
    list.forEach(function (iv) { var f = featOf(iv, key); if (f && f.suggestion) tips.push({ iv: iv, f: f }); });

    var h = '<a class="fp-back" href="#/?tab=features">← 기능별 분석</a>';
    h += '<section class="card hero fp-hero"><div class="eyebrow">기능별 정리</div><h1>' + esc(F.name) + "</h1>" +
      '<div class="meta-row"><span><b>인터뷰</b> ' + list.length + "명" + (onlyMain ? " (본 인터뷰만)" : " (본 인터뷰 " + mains.length + " · 리허설 " + (list.length - mains.length) + ")") + "</span>" +
      (OV.updated ? "<span><b>최종 반영</b> " + esc(OV.updated) + "</span>" : "") + "</div>" +
      (C.lead ? '<p class="lead">' + esc(C.lead) + "</p>" : "") + "</section>";

    // 숫자 3개
    var s1 = '<div class="card fp-stat"><div class="fp-num">' + mainPos + "<small> / " + mainAns + '명</small></div><div class="fp-lbl">본 인터뷰에서 긍정 반응<br>' +
      ["mix", "neu", "neg"].filter(function (k) { return cnt[k]; }).map(function (k) { return SENTI[k] + " " + cnt[k]; }).join(" · ") + (list.length - mains.length && !onlyMain ? " (리허설 포함)" : "") + "</div></div>";
    var s2;
    if (SD.length) {
      var d = SD[0];
      s2 = '<div class="card fp-stat"><div class="fp-num">' + (d.preAvg != null ? r1(d.preAvg) + " → " : "") + r1(d.postAvg) + '</div><div class="fp-lbl">\'' + esc(d.menu) + "' 관심도(5점)<br>" +
        (d.preAvg != null ? "사전 설문 → 써본 뒤 · " : "써본 뒤 · ") + d.nq + "명, " + d.up.length + "명 상승·" + d.down.length + "명 하락</div></div>";
    } else {
      var SV = { pos: 5, mix: 3, neu: 3, neg: 1 }, ss = 0, sn = 0;
      list.forEach(function (iv) { var f = featOf(iv, key); if (f && SV[f.sentiment] != null) { ss += SV[f.sentiment]; sn++; } });
      s2 = '<div class="card fp-stat"><div class="fp-num">' + (sn ? r1(ss / sn) : "-") + '<small> / 5</small></div><div class="fp-lbl">인터뷰 반응 점수<br>(' + (key === "repair" ? "설문은 사고 분석과 한 문항으로 묶여 있음" : "설문 문항 없음") + ' · 긍정 5·조건부/중립 3·부정 1)</div></div>';
    }
    var s3 = C.stat ? '<div class="card fp-stat"><div class="fp-num">' + esc(C.stat.num) + "<small>" + esc(C.stat.unit || "") + '</small></div><div class="fp-lbl">' + esc(C.stat.label) + "</div></div>"
      : '<div class="card fp-stat"><div class="fp-num">' + tips.length + '<small>건</small></div><div class="fp-lbl">테스터 제안' + (opps.length ? " · 종합 제안 " + opps.length + "건" : "") + "</div></div>";
    h += '<div class="fp-stats">' + s1 + s2 + s3 + "</div>";

    // 판정
    if (V.badge) {
      h += '<div class="card fp-verdict ' + V.badge + '">' + badge(V.badge) + "<div><b>" + esc(V.line || "") + "</b>" +
        (C.verdictNote ? '<div class="muted">' + esc(C.verdictNote) + "</div>" : "") +
        (V.why ? '<details class="fp-why"><summary>판정 근거 보기</summary><p>' + esc(V.why) + "</p></details>" : "") + "</div></div>";
    }
    if (onlyMain) h += '<div class="note" style="margin:12px 0 0">리허설을 빼고 집계했습니다. 판정·정리 문구는 전체 인터뷰 기준입니다.</div>';

    var qHtml = function (q) {
      var iv = byId(q.iv); if (!iv) return "";
      return '<blockquote class="fp-quote"><a href="#" class="fp-q" data-iv="' + esc(q.iv) + '" data-find="' + esc(q.find || "") + '">"' + esc(q.text) + '"</a><cite><a href="#/i/' + esc(iv.id) + '">' + esc(iv.name) + "</a></cite></blockquote>";
    };
    // 핵심 결론
    if ((C.conclusions || []).length) {
      h += '<h2 class="fp-h2">핵심 결론</h2><div class="fp-concl">' + C.conclusions.map(function (c, i) {
        return '<div class="card"><h3>' + (i + 1) + ". " + esc(c.title) + "</h3><p>" + esc(c.body) + "</p>" + (c.quotes || []).map(qHtml).join("") +
          ((c.chips || []).length ? '<div class="fp-chips">' + c.chips.map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") + "</div>" : "") + "</div>";
      }).join("") + "</div>";
    }
    // 용도 묶음
    if (C.groups) {
      h += '<h2 class="fp-h2">' + esc(C.groups.title) + '</h2><div class="card fp-groups">' + C.groups.rows.map(function (r) {
        var n = r.ivs.filter(function (id) { return byIv[id]; }).length;
        return '<div class="fp-grow"><div><b>' + esc(r.label) + '</b> <span class="muted">' + n + '명</span><div class="fp-bar"><i style="width:' + (list.length ? n / list.length * 100 : 0) + '%"></i></div></div><div>' + esc(r.desc) + "</div></div>";
      }).join("") + (C.groups.note ? '<p class="muted fp-note">' + esc(C.groups.note) + "</p>" : "") + "</div>";
    }
    // 우려·요청
    if ((C.concerns || []).length || (C.requests || []).length) {
      var li = function (arr) { return '<ul class="fp-list">' + arr.map(function (x) { return "<li><b>" + esc(x.h) + "</b> — " + esc(x.text) + "</li>"; }).join("") + "</ul>"; };
      h += '<h2 class="fp-h2">우려와 개선 요청</h2><div class="fp-two">' +
        ((C.concerns || []).length ? '<div class="card"><h3>우려</h3>' + li(C.concerns) + "</div>" : "") +
        ((C.requests || []).length ? '<div class="card"><h3>개선 요청</h3>' + li(C.requests) + "</div>" : "") + "</div>";
    }
    // 추가 묶음
    (C.sections || []).forEach(function (s) {
      h += '<h2 class="fp-h2">' + esc(s.title) + '</h2><div class="card">' + (s.body ? "<p style=\"margin-top:0\">" + esc(s.body) + "</p>" : "") +
        ((s.bullets || []).length ? '<ul class="fp-list">' + s.bullets.map(function (x) { return "<li><b>" + esc(x.h) + "</b> — " + esc(x.text) + "</li>"; }).join("") + "</ul>" : "") + "</div>";
    });
    // 제안 (정리 내용이 없는 기능, 또는 종합 제안이 있을 때)
    if (opps.length || (!C.requests && tips.length)) {
      h += '<h2 class="fp-h2">제안</h2><div class="fp-two">';
      if (opps.length) h += '<div class="card"><h3>종합 제안</h3><ul class="fp-list">' + opps.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div>";
      if (tips.length) h += '<div class="card"><h3>테스터 제안 ' + tips.length + '</h3><ul class="fp-list">' + tips.map(function (x) {
        return '<li><a href="#/i/' + esc(x.iv.id) + '">' + esc(x.iv.name) + "</a> — " + esc(x.f.suggestion) + "</li>";
      }).join("") + "</ul></div>";
      h += "</div>";
    }

    // 테스터별 반응
    var filt = [["all", "전체", list.length]].concat(["pos", "mix", "neu", "neg", "na"].filter(function (k) { return cnt[k]; }).map(function (k) { return [k, SENTI[k], cnt[k]]; }));
    h += '<h2 class="fp-h2">테스터별 반응</h2><div class="fp-filter">' + filt.map(function (f, i) {
      return '<button type="button" class="sort-chip' + (i ? "" : " on") + '" data-fpf="' + f[0] + '">' + f[1] + " <b>" + f[2] + "</b></button>";
    }).join("") + "</div>";
    h += '<div class="table-wrap"><table class="fp-table"><thead><tr><th style="width:150px">테스터</th><th style="width:80px">반응</th><th>' + (C.rows ? "반응 요약" : "반응") + '</th><th style="width:28%">발언</th></tr></thead><tbody>';
    list.forEach(function (iv) {
      var f = featOf(iv, key), s = f ? f.sentiment || "na" : "na";
      var txt = (C.rows && C.rows[iv.id]) || (f ? f.reaction : "응답 없음");
      var q = (C.rowQuotes && C.rowQuotes[iv.id]) || featQuote(iv, key);
      h += '<tr data-s="' + s + '"><td class="fp-who"><a href="#/i/' + esc(iv.id) + '">' + esc(iv.name) + "</a>" + (iv.type === "리허설" ? ' <span class="badge rehearsal">리허설</span>' : "") +
        '<span class="muted">' + esc(typeOfIv(iv.id) || "") + "</span></td><td>" + senti(s) + "</td><td>" + esc(txt) +
        (f && f.suggestion && !C.rows ? '<div class="sugg">제안 · ' + esc(f.suggestion) + "</div>" : "") + "</td>" +
        '<td class="fp-qcell">' + (q ? '<a href="#" class="fp-q" data-iv="' + esc(iv.id) + '" data-find="' + esc(q.find || "") + '">"' + esc(q.text) + '"</a>' : '<span class="muted">—</span>') + "</td></tr>";
    });
    h += "</tbody></table></div>";

    // 설문 분포
    if (SD.length) {
      h += '<h2 class="fp-h2">설문 — 관심도 변화</h2>';
      SD.forEach(function (d) {
        h += '<div class="card fp-survey"><h3>' + esc(d.menu) + "</h3>" +
          (d.np ? '<div class="fp-srow"><span>사전 설문 <b>' + r1(d.preAvg) + "</b></span>" + distBar(d.pre, d.np) + "</div>" : "") +
          '<div class="fp-srow"><span>써본 뒤 <b>' + r1(d.postAvg) + "</b></span>" + distBar(d.post, d.nq) + "</div>" +
          '<div class="fp-legend">' + LEVELS.map(function (l, i) { return '<span><i style="background:' + ["#173aa6", "#3b6cf0", "#9db6f7", "#c9ced8", "#a3aab8"][i] + '"></i>' + esc(l) + "</span>"; }).join("") + "</div>" +
          '<p class="muted fp-note">' + d.nq + "명 기준. " + (d.up.length ? "오른 사람 " + d.up.length + "명(" + d.up.map(esc).join("·") + ")" : "오른 사람 없음") + ", " +
          (d.down.length ? "내려간 사람 " + d.down.length + "명(" + d.down.map(esc).join("·") + ")" : "내려간 사람 없음") + "." +
          (/\(/.test(d.menu) || key === "ai_analysis" ? " 이 문항은 사고 영상 분석·예상 수리비·위반 신고를 묶어서 물었습니다." : "") + "</p></div>";
      });
    } else {
      h += '<p class="muted fp-note" style="margin-top:20px">이 기능은 인터뷰 후 설문에 별도 문항이 없어 설문 분포를 보여주지 않습니다.</p>';
    }
    h += '<p class="muted fp-note" style="margin-top:24px">반응 구분(긍정·조건부·중립·부정)은 인터뷰 요약 기준이며, 발언은 녹취 원문 그대로입니다. 발언을 누르면 원문 위치로 이동합니다.</p>';
    main.innerHTML = h;

    Array.prototype.forEach.call(main.querySelectorAll("[data-fpf]"), function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-fpf");
        Array.prototype.forEach.call(main.querySelectorAll("[data-fpf]"), function (x) { x.classList.toggle("on", x === b); });
        Array.prototype.forEach.call(main.querySelectorAll(".fp-table tbody tr"), function (tr) { tr.hidden = k !== "all" && tr.getAttribute("data-s") !== k; });
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll(".fp-q"), function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var id = a.getAttribute("data-iv"), find = a.getAttribute("data-find");
        loadTranscript(id, function (turns) {
          var i = findTurn(turns, find);
          location.hash = trLink(id, i >= 0 ? turns[i].t : "", find).slice(1);
        });
      });
    });
  }

  // ---------- 모집 기준 (#/recruit) ----------
  function sidoOf(r) {
    r = String(r || "");
    if (/^서울|강남구|영등포|성북구|강동구|송파|마포/.test(r)) return "서울";
    if (/^인천/.test(r)) return "인천";
    if (/^경기|^경시|화성|동탄|수원|용인|성남|고양|부천|안양|평택|시흥|파주|의정부|남양주|양주|의왕/.test(r)) return "경기";
    return r.split(/\s/)[0] || "미기재";
  }
  function hbar(rows, opts) {
    opts = opts || {};
    var max = 0; rows.forEach(function (r) { if (r[1] > max) max = r[1]; });
    return '<div class="rc-bars">' + rows.map(function (r) {
      return '<div class="rc-bar"><span class="rc-bl">' + esc(r[0]) + '</span><span class="rc-bt"><i style="width:' + (max ? Math.max(2, r[1] / max * 100) : 0) + '%"></i></span>' +
        '<span class="rc-bv">' + r[1] + (opts.unit || "") + (r[2] ? ' <small>' + esc(r[2]) + "</small>" : "") + "</span></div>";
    }).join("") + "</div>";
  }
  function renderRecruit() {
    var R = window.RECRUIT;
    if (!R) { main.innerHTML = '<div class="empty">모집 기준 자료가 아직 없습니다.</div>'; return; }
    var h = '<section class="card hero"><div class="eyebrow">모집 기준</div><h1>체험단 지원자와 테스터 모집 기준</h1>' +
      '<p class="muted" style="margin:0">' + esc(R.lead) + "</p></section>";
    h += '<div class="rc-stats">' + R.stats.map(function (s) {
      return '<div class="card rc-stat"><div class="fp-num">' + esc(s.num) + "<small>" + esc(s.unit) + '</small></div><div class="fp-lbl">' + esc(s.label) + "</div></div>";
    }).join("") + "</div>";

    h += '<h2 class="fp-h2">지원자 구성 <span class="sub" style="font-weight:500;font-size:13px;color:var(--text-3)">537명</span></h2><div class="rc-grid">' +
      R.charts.map(function (c) { return '<div class="card"><h3 class="rc-h3">' + esc(c.title) + "</h3>" + hbar(c.rows) + "</div>"; }).join("") + "</div>";

    h += '<h2 class="fp-h2">테스터 조건</h2><div class="rc-two"><div class="card"><ol class="rc-cond">' +
      R.conditions.map(function (c) { return "<li><b>" + esc(c.h) + "</b>" + (c.why ? '<span class="muted">' + esc(c.why) + "</span>" : "") + "</li>"; }).join("") +
      '</ol></div><div class="card"><h3 class="rc-h3">조건을 차례로 적용한 후보 수</h3><div class="rc-funnel">' +
      R.funnel.map(function (f, i) {
        return '<div class="rc-fstep' + (i === R.funnel.length - 1 ? " last" : "") + '"><span class="rc-fbar" style="width:' + Math.max(18, f[1] / R.funnel[0][1] * 100) + '%"><b>' + f[1] + '</b>명</span><span class="rc-flbl">' + esc(f[0]) + "</span></div>";
      }).join("") + "</div></div></div>";

    var S = R.selection;
    h += '<h2 class="fp-h2">20명 선정 방식</h2><p class="muted" style="margin:-4px 0 12px">' + esc(S.note) + '</p><div class="rc-two">' +
      S.groups.map(function (g) {
        return '<div class="card"><h3 class="rc-h3">' + esc(g.label) + " " + g.total + '명</h3><table class="rc-table">' +
          g.rows.map(function (r) { return "<tr><td>" + esc(r[0]) + '</td><td class="num">' + r[1] + "명</td></tr>"; }).join("") + "</table></div>";
      }).join("") + '</div><div class="card" style="margin-top:12px"><h3 class="rc-h3">선정 순서</h3><ol class="rc-steps">' +
      S.steps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol></div>";

    h += '<h2 class="fp-h2">4개 주요 타깃</h2><div class="rc-grid">' + R.personas.map(function (p) {
      return '<div class="card rc-persona"><div class="rc-pid">' + esc(p.id) + '</div><h3 class="rc-h3">' + esc(p.name) + ' <span class="muted" style="font-weight:500">· 후보 ' + p.n + "명</span></h3>" +
        '<p class="muted">' + esc(p.who) + '</p><div class="rc-hypo"><b>확인할 가설</b> ' + esc(p.hypo) + '</div><div class="rc-tags">' +
        p.tags.map(function (x) { return "<span>#" + esc(x) + "</span>"; }).join("") + "</div></div>";
    }).join("") + '</div><p class="muted" style="font-size:13px;margin-top:8px">' + esc(R.personaNote) + "</p>";

    // 실제 인터뷰 참여자 구성 (자동 집계)
    var people = sorted().map(function (iv) { var s = SURVEYS[iv.id]; if (!s) return null; var b = {}; (s.basic || []).forEach(function (x) { b[x[0]] = x[1]; }); return { iv: iv, b: b }; }).filter(Boolean);
    var checks = [
      ["20~40대", function (b) { return /^[234]0대/.test(b["연령대"] || ""); }],
      ["주 3일 이상 운전", function (b) { return parseInt(b["주간 운전 빈도"], 10) >= 3; }],
      ["운전 경력 5년 이상", function (b) { return /5년 이상|10년 이상/.test(b["운전 경력"] || ""); }],
      ["서울·경기", function (b) { var s = sidoOf(b["지역"]); return s === "서울" || s === "경기"; }],
      ["2015년식 이상 차량 보유", function (b) { var ys = String(b["보유 차량"] || "").match(/20\d\d/g) || []; return ys.some(function (y) { return +y >= 2015; }); }]
    ];
    h += '<h2 class="fp-h2">실제 인터뷰 참여자 구성 <span style="font-weight:500;font-size:13px;color:var(--text-3)">사전 설문 ' + people.length + "명 · 자동 집계</span></h2>" +
      '<div class="card"><table class="rc-table rc-check"><thead><tr><th>조건</th><th class="num">해당</th><th>조건 밖 (비교군·리허설 포함)</th></tr></thead><tbody>' +
      checks.map(function (c) {
        var out = people.filter(function (p) { return !c[1](p.b); });
        return "<tr><td>" + esc(c[0]) + '</td><td class="num"><b>' + (people.length - out.length) + "</b> / " + people.length + '</td><td class="muted">' +
          (out.length ? out.map(function (p) { return '<a href="#/i/' + esc(p.iv.id) + '">' + esc(p.iv.name) + "</a>" + (p.iv.type === "리허설" ? "(리허설)" : ""); }).join(", ") : "-") + "</td></tr>";
      }).join("") + '</tbody></table><p class="muted" style="font-size:12.5px;margin:10px 0 0">성별과 차량 금액대·빌트인캠 여부는 사전 설문에 없어 집계하지 않았습니다. 연식은 보유 차량 중 하나라도 2015년식 이상이면 해당으로 셉니다.</p></div>';
    var dist = function (key, fn) { var m = {}; people.forEach(function (p) { var v = fn ? fn(p.b[key]) : (p.b[key] || "미기재"); m[v] = (m[v] || 0) + 1; }); return Object.keys(m).map(function (k) { return [k, m[k]]; }); };
    var ord = function (rows, order) { return rows.sort(function (a, b) { var ia = order.indexOf(a[0]), ib = order.indexOf(b[0]); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || b[1] - a[1]; }); };
    h += '<div class="rc-grid" style="margin-top:12px">' +
      '<div class="card"><h3 class="rc-h3">연령대</h3>' + hbar(ord(dist("연령대"), ["20대", "30대", "40대", "50대", "60대 이상"]), { unit: "명" }) + "</div>" +
      '<div class="card"><h3 class="rc-h3">운전 경력</h3>' + hbar(ord(dist("운전 경력"), ["1년 미만", "1년 이상~3년 미만", "3년 이상~5년 미만", "5년 이상~10년 미만", "10년 이상"]), { unit: "명" }) + "</div>" +
      '<div class="card"><h3 class="rc-h3">지역</h3>' + hbar(ord(dist("지역", sidoOf), ["서울", "경기", "인천"]), { unit: "명" }) + "</div>" +
      '<div class="card"><h3 class="rc-h3">주간 운전 빈도</h3>' + hbar(ord(dist("주간 운전 빈도"), ["7일", "6일", "5일", "4일", "3일", "2일", "1일"]), { unit: "명" }) + "</div></div>";

    var P = R.process;
    h += '<h2 class="fp-h2">진행 방식</h2><p class="muted" style="margin:-4px 0 12px">' + esc(P.note) + '</p><div class="rc-flow">' +
      P.steps.map(function (s, i) { return '<div class="card' + (i === 0 ? " now" : "") + '"><div class="rc-pid">' + esc(s[0]) + '</div><b>' + esc(s[1]) + '</b><p class="muted">' + esc(s[2]) + "</p></div>"; }).join("") +
      '</div><p class="muted" style="font-size:13px;margin-top:8px">' + esc(P.alt) + "</p>";

    h += '<details class="card rc-more"><summary>베타테스트에서 분석할 정보 (' + R.analysis.length + '개)</summary><table class="rc-table"><thead><tr><th>알고 싶은 것</th><th>보는 데이터</th><th>언제 모으나</th></tr></thead><tbody>' +
      R.analysis.map(function (r) { return "<tr><td><b>" + esc(r[0]) + "</b></td><td>" + esc(r[1]) + '</td><td class="muted nowrap">' + esc(r[2]) + "</td></tr>"; }).join("") + "</tbody></table></details>";
    h += '<details class="card rc-more"><summary>결과가 예상과 다를 때 (' + R.ifThen.length + '개)</summary><table class="rc-table"><thead><tr><th>이런 결과가 나오면</th><th>이렇게 해석하고</th><th>이렇게 움직입니다</th></tr></thead><tbody>' +
      R.ifThen.map(function (r) { return "<tr><td><b>" + esc(r[0]) + "</b></td><td>" + esc(r[1]) + "</td><td>" + esc(r[2]) + "</td></tr>"; }).join("") + "</tbody></table></details>";
    h += '<p class="muted" style="font-size:12.5px;margin-top:16px">자료: ' + esc(R.source) + "</p>";
    main.innerHTML = h;
  }

  // ---------- 인터뷰 일정 (#/schedule) ----------
  function renderSchedule(params) {
    var list = sorted().filter(function (iv) { return /^\d{4}-\d{2}-\d{2}$/.test(iv.date || ""); });
    if (!list.length) { main.innerHTML = '<div class="empty">일정이 있는 인터뷰가 없습니다.</div>'; return; }
    var byDate = {};
    list.forEach(function (iv) { (byDate[iv.date] = byDate[iv.date] || []).push(iv); });
    Object.keys(byDate).forEach(function (d) { byDate[d].sort(function (a, b) { return (a.time || "").localeCompare(b.time || ""); }); });
    var dates = Object.keys(byDate).sort(), first = dates[0], last = dates[dates.length - 1];
    var nMain = list.filter(function (i) { return i.type !== "리허설"; }).length;
    var DOW = ["일", "월", "화", "수", "목", "금", "토"];
    function md(d) { return (+d.slice(5, 7)) + "/" + (+d.slice(8, 10)); }
    var h = '<section class="card hero"><div class="eyebrow">인터뷰 일정</div><h1>사전 인터뷰 일정</h1>' +
      '<div class="meta-row"><span><b>기간</b> ' + md(first) + " ~ " + md(last) + "</span><span><b>전체</b> " + list.length + "건</span><span><b>본 인터뷰</b> " + nMain + "건</span>" +
      (list.length - nMain ? "<span><b>리허설</b> " + (list.length - nMain) + "건</span>" : "") + "<span><b>진행일</b> " + dates.length + "일</span></div>" +
      '<p class="muted" style="margin:0;font-size:13px">이름을 누르면 해당 인터뷰 요약으로 이동합니다.</p></section>';
    var y = +first.slice(0, 4), m = +first.slice(5, 7) - 1, ly = +last.slice(0, 4), lm = +last.slice(5, 7) - 1;
    while (y < ly || (y === ly && m <= lm)) {
      var start = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate(), cnt = 0;
      for (var dd = 1; dd <= days; dd++) { var key0 = y + "-" + ("0" + (m + 1)).slice(-2) + "-" + ("0" + dd).slice(-2); if (byDate[key0]) cnt += byDate[key0].length; }
      h += '<section class="card cal"><h2>' + y + "년 " + (m + 1) + '월 <span class="sub">' + cnt + "건</span></h2>" +
        '<div class="cal-grid">' + DOW.map(function (w, i) { return '<div class="cal-dow' + (i === 0 ? " sun" : i === 6 ? " sat" : "") + '">' + w + "</div>"; }).join("");
      for (var b = 0; b < start.getDay(); b++) h += '<div class="cal-cell empty"></div>';
      for (var d = 1; d <= days; d++) {
        var key = y + "-" + ("0" + (m + 1)).slice(-2) + "-" + ("0" + d).slice(-2), items = byDate[key] || [], wd = new Date(y, m, d).getDay();
        h += '<div class="cal-cell' + (items.length ? " has" : "") + (wd === 0 ? " sun" : wd === 6 ? " sat" : "") + '"><div class="cal-d">' + d +
          (items.length ? '<span class="cal-n">' + items.length + "건</span>" : "") + "</div>" +
          items.map(function (iv) {
            return '<a class="cal-ev' + (iv.type === "리허설" ? " reh" : "") + '" href="#/i/' + esc(iv.id) + '" title="' + esc(iv.name + " · " + (iv.persona || "")) + '">' +
              (iv.time ? '<span class="cal-t">' + esc(iv.time) + "</span>" : "") + '<span class="cal-nm">' + esc(iv.name) + "</span></a>";
          }).join("") + "</div>";
      }
      h += "</div></section>";
      m++; if (m > 11) { m = 0; y++; }
    }
    h += '<section class="card cal-list"><h2>날짜별 목록</h2>' + dates.map(function (d) {
      var wd = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).getDay();
      return '<div class="cal-li"><div class="cal-li-d">' + md(d) + " (" + DOW[wd] + ')</div><div class="cal-li-items">' + byDate[d].map(function (iv) {
        return '<a href="#/i/' + esc(iv.id) + '"><span class="cal-t">' + esc(iv.time || "시간 미기록") + "</span> <b>" + esc(iv.name) + "</b> " + typeBadge(iv) +
          (iv.duration ? ' <span class="muted">' + esc(iv.duration) + "</span>" : "") + "</a>";
      }).join("") + "</div></div>";
    }).join("") + "</section>";
    main.innerHTML = h;
  }

  function route() {
    document.body.classList.remove("nav-open");
    var H = parseHash();
    var m = /^\/i\/([^/]+)(\/transcript)?$/.exec(H.path);
    var fm = /^\/f\/([^/]+)$/.exec(H.path);
    if (H.path !== "/search") document.getElementById("gSearch").value = "";
    if (H.path === "/search") {
      renderNav(null, false);
      document.title = "검색: " + (H.params.q || "") + " · FINE Alaseo 베타 사전 인터뷰";
      renderSearch(H.params.q || "");
    } else if (H.path === "/recruit") {
      renderNav(null, false, "recruit");
      document.title = "모집 기준 · FINE Alaseo 베타 사전 인터뷰";
      renderRecruit();
    } else if (H.path === "/schedule") {
      renderNav(null, false, "schedule");
      document.title = "인터뷰 일정 · FINE Alaseo 베타 사전 인터뷰";
      renderSchedule(H.params);
    } else if (fm) {
      renderNav(null, true);
      var fk = decodeURIComponent(fm[1]);
      document.title = featName(fk) + " · FINE Alaseo 베타 사전 인터뷰";
      renderFeature(fk);
    } else if (m) {
      var iv = byId(decodeURIComponent(m[1]));
      renderNav(iv ? iv.id : null, false);
      if (!iv) { main.innerHTML = '<div class="empty">해당 인터뷰를 찾을 수 없습니다. <a href="#/" style="color:var(--brand)">전체 요약으로</a></div>'; return; }
      document.title = iv.name + (m[2] ? " 원문" : " 요약") + " · FINE Alaseo 베타 사전 인터뷰";
      if (m[2]) renderTranscript(iv, H.params); else renderInterview(iv);
    } else {
      renderNav(null, true);
      document.title = "FINE Alaseo 베타 사전 인터뷰";
      renderOverview(H.params);
    }
    if (!(m && m[2] && H.params.at)) window.scrollTo(0, 0);
  }

  document.getElementById("updated").textContent = OV.updated ? "최종 반영 " + OV.updated : "";
  document.getElementById("menuBtn").addEventListener("click", function () { document.body.classList.toggle("nav-open"); });
  document.getElementById("gSearchForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var q = document.getElementById("gSearch").value.trim();
    if (q) location.hash = "#/search?q=" + encodeURIComponent(q);
  });
  window.addEventListener("hashchange", route);
  route();
})();
