#!/usr/bin/env node
/*
 * 사이트 '원문 편집'에서 내보낸 수정본(JSON)을 data/transcripts/<id>.js 에 반영합니다.
 *   node tools/apply_edits.js 원문수정본_YYYYMMDD_HHMM.json [--dry]
 * - 반영 전후 바뀐 발화를 요약해 보여주고,
 * - 요약·종합 데이터(interviews.js, overview.js)의 find / sfind 문구가 수정된 원문에서 여전히 찾아지는지 검사합니다.
 *   찾아지지 않는 문구는 목록으로 출력하므로, 원문에 맞게 find 문구를 고친 뒤 다시 암호화합니다.
 */
"use strict";
const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const dry = args.includes("--dry");
if (!file) { console.error("사용법: node tools/apply_edits.js <수정본.json> [--dry]"); process.exit(1); }

const root = path.join(__dirname, "..");
const data = JSON.parse(fs.readFileSync(file, "utf8"));
if (data.format !== "fine-transcript-edits") { console.error("수정본 파일 형식이 아닙니다."); process.exit(1); }

function loadTranscript(id) {
  const p = path.join(root, "data/transcripts", id + ".js");
  let turns = null;
  const window = { __registerTranscript: (_id, t) => { turns = t; } };
  new Function("window", fs.readFileSync(p, "utf8"))(window);
  return turns;
}
function writeTranscript(id, turns) {
  const J = JSON.stringify;
  const body = turns.map((t) => '{\n"s": ' + J(t.s || "") + ',\n"t": ' + J(t.t || "") + ',\n"x": ' + J(t.x || "") + "\n}").join(",\n");
  const out = "// 자동 생성 파일: tools/build_transcripts.py 로 만들어진 뒤, 사이트 '원문 편집' 수정본(tools/apply_edits.js)이 반영됐습니다.\n" +
    "window.__registerTranscript(" + JSON.stringify(id) + ", [\n" + body + "\n]);\n";
  fs.writeFileSync(path.join(root, "data/transcripts", id + ".js"), out);
}
const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, "");

const changed = {};
for (const [id, rec] of Object.entries(data.interviews || {})) {
  if (!/^i\d+$/.test(id) || !Array.isArray(rec.turns)) { console.warn("건너뜀:", id); continue; }
  const before = loadTranscript(id);
  const after = rec.turns.map((t) => ({ s: String(t.s || ""), t: String(t.t || ""), x: String(t.x || "") }));
  const edited = rec.turns.filter((t) => t._e).length, added = rec.turns.filter((t) => t._n).length;
  console.log(`\n[${id}] ${rec.name || ""}: 발화 ${before.length} → ${after.length} (수정 ${edited} · 추가 ${added} · 삭제 ${rec.del || 0})`);
  rec.turns.forEach((t, i) => {
    if (t._e || t._n) console.log(`  ${t._n ? "+" : "~"} ${t.s} ${t.t}: ${String(t.x).slice(0, 70).replace(/\n/g, " ")}${t.x.length > 70 ? "…" : ""}`);
  });
  changed[id] = after;
  if (!dry) writeTranscript(id, after);
}

// find / sfind 검사
const window = {};
for (const f of ["interviews.js", "overview.js"]) new Function("window", fs.readFileSync(path.join(root, "data", f), "utf8"))(window);
const T = {};
const getT = (id) => (T[id] = T[id] || changed[id] || loadTranscript(id));
const broken = [];
function check(id, phrase, where) {
  if (!phrase || !changed[id]) return;
  const all = getT(id).map((t) => norm(t.x));
  if (!all.some((x) => x.includes(norm(phrase)))) broken.push(`${id} · ${where}: "${phrase}"`);
}
for (const iv of window.INTERVIEWS || []) {
  (iv.quotes || []).forEach((q) => check(iv.id, q.find, "인상적인 발언 · " + (q.topic || "")));
  (iv.features || []).forEach((f) => (f.sfind || []).forEach((s) => check(iv.id, s, "제안 · " + f.key)));
  (iv.ideas || []).forEach((d) => (d.sfind || []).forEach((s) => check(iv.id, s, "아이디어")));
}
const OV = window.OVERVIEW || {};
(OV.conclusions || []).forEach((c) => (c.voices || []).forEach((v) => check(v.iv, v.find, "핵심 결론 · " + c.title.slice(0, 20))));
((window.AI_EXPECT || {}).people || []).forEach((p) => (p.quotes || []).forEach((q) => check(p.iv, q.find, "AI 기대")));
Object.entries(window.FEATURE_PAGES || {}).forEach(([k, fp]) => {
  (fp.conclusions || []).forEach((c) => (c.quotes || []).forEach((q) => check(q.iv, q.find, "기능 페이지 · " + k)));
  Object.entries(fp.rowQuotes || {}).forEach(([id, q]) => check(id, q.find, "기능 페이지 표 · " + k));
});

console.log(`\n${dry ? "(미리보기, 파일은 바꾸지 않음) " : ""}반영 대상 ${Object.keys(changed).length}건`);
if (broken.length) { console.log(`원문에서 찾지 못한 인용 문구 ${broken.length}개 — find 문구를 수정된 원문에 맞게 고쳐야 합니다:`); broken.forEach((b) => console.log("  - " + b)); }
else console.log("인용 문구(find/sfind)는 모두 수정된 원문에서 찾아집니다.");
