#!/usr/bin/env python3
"""프로토타입 사용 기록(xlsx: '테스트_세션' + '<닉네임>_상세기록' 시트) → data/usage.js

  python3 tools/build_usage.py 기록.xlsx data/usage.js --map "<기록상 이름>=<인터뷰 이름>" [--other-device i02]

- 테스터 이름은 interviews.js 의 name 으로 맞춰 id 를 찾습니다(다르면 --map).
- 진행자의 시연 조작은 제외하고, 20분 넘게 아무 기록이 없으면 그 뒤는 잘라냅니다(기기를 켜 둔 채 남은 기록).
- 인원·비율은 사이트(app.js)에서 '본 인터뷰만 보기'에 맞춰 다시 계산하므로, 여기서는 테스터별 값만 만듭니다.
"""
import sys, re, json, argparse, statistics
import pandas as pd

ap = argparse.ArgumentParser()
ap.add_argument("xlsx"); ap.add_argument("out")
ap.add_argument("--map", action="append", default=[])
ap.add_argument("--other-device", action="append", default=[])
a = ap.parse_args()
alias = {}
for m in a.map:
    k, v = m.split("=", 1); alias[k.strip().lower()] = v.strip()

# interviews.js 의 id·name
src = open("data/interviews.js", encoding="utf8").read()
name2id = {}
for m in re.finditer(r'id:\s*"(i\d+)",\s*\n\s*name:\s*"([^"]+)"', src):
    name2id[m.group(2).lower()] = m.group(1)

x = pd.read_excel(a.xlsx, sheet_name=None)
d = pd.concat([v for k, v in x.items() if k != "테스트_세션"], ignore_index=True)
d["시각"] = pd.to_datetime(d["시각"])
def tid(n):
    n = str(n).strip(); n2 = alias.get(n.lower(), n)
    return name2id.get(n2.lower())
d["id"] = d["테스터"].map(tid)
miss = d[d["id"].isna()]["테스터"].unique()
if len(miss): sys.exit("interviews.js 이름과 맞지 않는 테스터: %s (--map 필요)" % list(miss))
d = d.sort_values(["id", "시각"], kind="stable")
d["code"] = d["화면"].astype(str).map(lambda s: (re.search(r"\(([^)]+)\)\s*$", s) or [None, s])[1])

FEAT = {"park": "home_card", "drive": "home_card", "alertWeb": "home_card", "reports": "drive_log", "score": "drive_score", "scoreGuide": "drive_score",
        "parking": "parking", "parkLot": "parking", "accList": "ai_analysis", "accWrite": "ai_analysis", "aiVault": "ai_analysis", "repList": "repair",
        "vioList": "report", "vioDetail": "report", "vioWrite": "report", "vault": "vault", "player": "vault"}
for c in "mycar records recDetail recAdd consum maint tip tips cycle carInfo itemPick".split(): FEAT[c] = "car_care"
for c in "bbvideo bbRec bbMap bbType bbRecList bbList bbSearch bbLoc viewer live fullscreen aiEdit bbset fw setPage device".split(): FEAT[c] = "video"
for c in "gb gbDetail gbShareD gbDb gbHelpW gbReport gbMapPick gbAct gbVaultPick".split(): FEAT[c] = "together"
for c in "visited visitedPast visitedYear visitedShare".split(): FEAT[c] = "places"
def feat(r):
    if r["code"] == "report": return "repair" if "예상 수리비" in str(r["화면"]) else "ai_analysis"
    return FEAT.get(r["code"], "")
d["feat"] = d.apply(feat, axis=1)

DEEP = [  # (기능, 화면 이름, 조건)
    ("ai_analysis", "사고 분석 리포트", lambda r: r["code"] == "report" and r["feat"] == "ai_analysis"),
    ("ai_analysis", "AI 결과 보관함", lambda r: r["code"] == "aiVault"),
    ("repair", "예상 수리비 리포트", lambda r: r["code"] == "report" and r["feat"] == "repair"),
    ("report", "위반 상세", lambda r: r["code"] == "vioDetail"),
    ("report", "위반 신고 작성", lambda r: r["code"] == "vioWrite"),
    ("video", "영상 뷰어", lambda r: r["code"] == "viewer"),
    ("video", "영상 지도", lambda r: r["code"] == "bbMap"),
    ("video", "라이브 뷰", lambda r: r["code"] == "live"),
    ("video", "AI 영상 편집", lambda r: r["code"] == "aiEdit"),
    ("together", "도와줘요 상세", lambda r: r["code"] == "gbDetail"),
    ("together", "공공DB", lambda r: r["code"] == "gbDb"),
    ("together", "직접 작성(도와줘요·제보해요)", lambda r: r["code"] in ("gbHelpW", "gbReport")),
    ("car_care", "정비·소모품 상세", lambda r: r["code"] in ("consum", "maint")),
    ("car_care", "기록 목록", lambda r: r["code"] == "records"),
    ("car_care", "기록 추가", lambda r: r["code"] == "recAdd"),
    ("home_card", "주차 리포트", lambda r: r["code"] == "park"),
    ("home_card", "주행 리포트", lambda r: r["code"] == "drive"),
    ("parking", "단속 알림 신청(외부)", lambda r: r["code"] == "alertWeb"),
]
POPS = {"AI 사고 영상 분석이란 ?": "ai_analysis", "AI 예상 수리비란?": "repair", "위반 신고 안내": "report", "Wi-Fi 연결 중이에요": "video"}
SKIP = {"홈", "", "vault"}

people = {}
for i, g in d.groupby("id", sort=True):
    g = g.reset_index(drop=True)
    gap = g["시각"].diff().dt.total_seconds().fillna(0)
    cut = g.index[gap > 1200]
    if len(cut): g = g.loc[: cut[0] - 1]
    g = g[g["종류"] != "시연 조작"].reset_index(drop=True)
    presses = g[g["종류"].isin(["누름", "탭 누름"])]
    mv = g[g["종류"] == "화면 이동"].copy()
    mv["stay"] = (mv["시각"].shift(-1) - mv["시각"]).dt.total_seconds()
    mv["pf"] = mv["feat"].shift(1)
    first5 = []
    for f in mv["feat"]:
        if f and f != "home" and f not in first5: first5.append(f)
        if len(first5) == 5: break
    # 기능 방문: 그 기능에 들어간 때부터 다른 기능(홈 포함)으로 옮길 때까지 머문 시간(초)
    feats = {}
    rows = list(mv.itertuples())
    k = 0
    while k < len(rows):
        f = rows[k].feat
        j = k + 1
        while j < len(rows) and rows[j].feat == f: j += 1
        if f:
            end = rows[j].시각 if j < len(rows) else g["시각"].max()
            feats.setdefault(f, []).append(round((end - rows[k].시각).total_seconds()))
        k = j
    deep = sorted({lab for f, lab, fn in DEEP if any(fn(r) for _, r in g.iterrows())})
    pops = {}
    for idx in g.index[g["종류"] == "팝업 열림"]:
        nm = g.loc[idx, "내용"]
        if nm not in POPS: continue
        p = pops.setdefault(nm, [0, 0, []]); p[0] += 1
        if idx + 1 in g.index and g.loc[idx + 1, "종류"] == "팝업 안 누름" and g.loc[idx + 1, "내용"] in ("닫기", "다음부터 그만 보기"):
            p[1] += 1; p[2].append(round((g.loc[idx + 1, "시각"] - g.loc[idx, "시각"]).total_seconds(), 1))
    chat = int(presses["내용"].astype(str).str.contains("챗봇 에게").sum())
    exits = int((g["종류"] == "이탈").sum())
    people[i] = {
        "min": round((g["시각"].max() - g["시각"].min()).total_seconds() / 60, 1),
        "presses": int(len(presses)), "first5": first5, "feat": feats, "deep": deep,
        "pop": pops, "chat": chat, "exits": exits,
        "otherDevice": i in a.other_device,
    }

out = "// 자동 생성: tools/build_usage.py (프로토타입 사용 기록). 직접 고치지 마세요.\nwindow.USAGE = " + json.dumps(
    {"people": people, "popupFeature": POPS}, ensure_ascii=False, indent=0) + ";\n"
open(a.out, "w", encoding="utf8").write(out)
print("wrote", a.out, len(people), "people")
