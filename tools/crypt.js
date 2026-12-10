#!/usr/bin/env node
/*
 * 사이트 데이터 암호화/복호화 (비밀번호 화면용)
 *
 *   SITE_PW='<비밀번호>' node tools/crypt.js enc   # data/*.js + data/transcripts/*.js → data/site.enc.json
 *   SITE_PW='<비밀번호>' node tools/crypt.js dec   # data/site.enc.json → data/*.js + data/transcripts/*.js (작업용 평문 복원)
 *
 * - 평문 데이터 파일은 .gitignore 로 저장소에 올라가지 않습니다. 저장소에는 site.enc.json 만 올립니다.
 * - 비밀번호는 저장소·CLAUDE.md 에 적지 않습니다.
 * - 형식: PBKDF2(SHA-256) 키 유도 → AES-256-GCM. 브라우저 WebCrypto(assets/gate.js)와 호환.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..");
const DATA = path.join(ROOT, "data");
const OUT = path.join(DATA, "site.enc.json");
const CORE = ["overview.js", "interviews.js", "surveys.js", "usage.js"];
const ITER = 250000;

const pw = process.env.SITE_PW;
const mode = process.argv[2];
if (!pw || !["enc", "dec"].includes(mode)) {
  console.error("usage: SITE_PW='...' node tools/crypt.js enc|dec");
  process.exit(1);
}

function key(salt) {
  return crypto.pbkdf2Sync(pw, salt, ITER, 32, "sha256");
}

if (mode === "enc") {
  const files = [];
  for (const f of CORE) files.push(["data/" + f, fs.readFileSync(path.join(DATA, f), "utf8")]);
  const tdir = path.join(DATA, "transcripts");
  for (const f of fs.readdirSync(tdir).filter((x) => x.endsWith(".js")).sort()) {
    files.push(["data/transcripts/" + f, fs.readFileSync(path.join(tdir, f), "utf8")]);
  }
  const plain = Buffer.from(JSON.stringify({ v: 1, files }), "utf8");
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(salt), iv);
  const ct = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
  fs.writeFileSync(OUT, JSON.stringify({ v: 1, kdf: "PBKDF2-SHA256", iter: ITER, salt: salt.toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64") }));
  console.log(`encrypted ${files.length} files → ${path.relative(ROOT, OUT)} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);
} else {
  const box = JSON.parse(fs.readFileSync(OUT, "utf8"));
  const raw = Buffer.from(box.ct, "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", crypto.pbkdf2Sync(pw, Buffer.from(box.salt, "base64"), box.iter, 32, "sha256"), Buffer.from(box.iv, "base64"));
  d.setAuthTag(raw.subarray(raw.length - 16));
  let plain;
  try { plain = Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]); }
  catch (e) { console.error("비밀번호가 맞지 않습니다."); process.exit(2); }
  const { files } = JSON.parse(plain.toString("utf8"));
  fs.mkdirSync(path.join(DATA, "transcripts"), { recursive: true });
  for (const [p, txt] of files) fs.writeFileSync(path.join(ROOT, p), txt);
  console.log(`decrypted ${files.length} files`);
}
