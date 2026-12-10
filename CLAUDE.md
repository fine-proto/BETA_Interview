# FINE Alaseo 베타 사전 인터뷰 사이트 — 작업 규칙

FINE Alaseo 베타테스트 전 진행한 1:1 사전 인터뷰(프로토타입 사용 + 인터뷰)의 요약·분석을 보여주는 정적 사이트입니다.
GitHub Pages(main 브랜치 루트)로 배포됩니다. 사용자는 이 사이트를 '인터뷰 정리'라고 부릅니다.

## 비밀번호·암호화 (중요)
- 사이트는 비밀번호 화면(assets/gate.js) 뒤에 있습니다. 데이터는 **암호화된 `data/site.enc.json` 한 파일만 저장소에 올라가고**, 평문 데이터(`data/*.js`, `data/transcripts/*.js`)는 .gitignore 로 올라가지 않습니다.
- 비밀번호는 저장소·이 파일에 절대 적지 않습니다. 모르면 사용자에게 묻습니다.
- 새로 클론한 뒤 작업 시작: `SITE_PW='<비밀번호>' node tools/crypt.js dec` → 평문 데이터 복원
- 데이터를 고친 뒤 커밋 전: `SITE_PW='<비밀번호>' node tools/crypt.js enc` → site.enc.json 갱신 (평문 파일은 커밋하지 않음)
- 로컬 확인은 file:// 가 아니라 `python3 -m http.server` 로 띄워서 합니다(fetch 사용).

## 구조
```
index.html                 화면 뼈대 (수정할 일 거의 없음)
assets/style.css           스타일
assets/app.js              렌더링·라우팅 (#/ 전체요약, #/i/<id> 요약, #/i/<id>/transcript 원문, #/search?q= 검색), Word 내려받기 내용 구성
assets/docx.js             의존성 없는 .docx 생성기 (인터뷰별 '내려받기' 버튼에서 사용)
data/overview.js           메인 '전체 요약 분석' 내용(OVERVIEW: conclusions·decisions·findings 등) + FEATURES + VERDICTS(기능 판정) + SURVEY_MENU_MAP + BASELINE_KEYS
data/interviews.js         인터뷰별 요약 데이터 (배열, 1명 = 객체 1개)
data/transcripts/<id>.js   비식별 처리된 원문 (tools/build_transcripts.py 로 생성)
data/site.enc.json         위 data/*.js·transcripts 전체를 비밀번호로 암호화한 파일 (저장소에는 이것만)
assets/gate.js             비밀번호 화면·복호화 후 앱 시작
tools/crypt.js             암호화(enc)/복호화(dec)
data/surveys.js            인터뷰를 마친 테스터의 사전 설문(SURVEYS)·인터뷰 직후 설문(POST_SURVEYS) (tools/build_surveys.py 로 생성)
tools/build_transcripts.py 원문 txt → 비식별 JS 변환 스크립트
tools/build_surveys.py     사전 설문 xlsx (+ --post 인터뷰 후 설문 xlsx) → data/surveys.js (닉네임↔id 매핑한 사람만 포함)
```

## 인터뷰 추가 절차 (사용자가 새 인터뷰를 올리고 요약·분석을 요청할 때마다)
1. 원문 확보: docx는 `pandoc 파일.docx -t plain --wrap=none -o raw.txt`, txt는 그대로. **원본 파일은 저장소에 커밋하지 않습니다.**
   한 줄 안에 화자 표기가 붙어 있으면(예: `…문콕 홍길동 차장 21:42`) 줄을 나눠 둡니다.
   `진행자 (00:55) 내용` / `응답자 (02:47) 내용` 형식이면 `화자 / 시간` + 다음 줄 내용으로 바꾸고, 응답자는 테스터 닉네임으로 바꿉니다.
   섹션 제목·메모 줄은 화자를 `구분`으로 두면 원문 화면에서 구분선으로 표시됩니다.
2. 원문 변환(비식별): 다음 id는 기존 마지막 id + 1 (i05, i06 …).
   ```
   python3 tools/build_transcripts.py raw.txt i05 data/transcripts/i05.js \
     --map "<진행자 실명>=진행자" [--map "홍길동=홍OO" ...]
   ```
   - 실행 후 `grep` 으로 실명이 남았는지 확인합니다.
3. `data/interviews.js` 배열 끝에 요약 객체 추가. 필드는 기존 항목과 같게 채웁니다.
   - 날짜·시각은 사용자가 공유한 '인터뷰 일정' 구글 시트에서 닉네임으로 찾습니다(링크는 실명이 있어 이 파일에 적지 않음 — claude.ai 프로젝트 메모리에 있음, 없으면 사용자에게 요청). 시트에 아직 일정이 없으면 시트를 다시 확인하고, 그래도 없으면 사용자에게 묻습니다. 시트의 실명은 저장소에 옮기지 않습니다.
   - `date`(YYYY-MM-DD), `time`(HH:MM, 모르면 "". 리허설 2건(i01·i02)은 시각 없이 두며 사용자에게 다시 묻지 않습니다), `duration`, `type`("본 인터뷰" | "리허설"), `persona`(잠정 유형)
   - `profile`, `features`(FEATURES의 key 사용, sentiment: pos/mix/neu/neg/na), `verdict`, `insights`, `quotes`, `baseline`(BASELINE_KEYS의 key)
   - 기능별 `suggestion`(제안)에는 `sfind: ["원문 고유 문구", ...]`를 함께 넣습니다('아이디어/제안' 탭에서 마우스 오버 시 원문 펼침). 기능에 묶이지 않는 제안은 `ideas: [{ key: "general", text, sfind }]`.
   - 제안 분류는 실제로 어떤 기능에 대한 말인지 원문 맥락으로 확인하고, 애매하면 사용자에게 묻습니다.
   - `quotes`는 `{ topic, text, find }` 형식. topic = 무엇에 대한 발언인지('기능 · 맥락'), find = 원문(data/transcripts)에 그대로 있는 고유 문구.
     요약 화면에서 커서를 올리면 find로 원문을 찾아 진행자 질문 + 해당 발화를 보여주므로, 추가 후 find가 원문에서 찾아지는지 확인합니다.
4. 설문 반영: 원본 응답은 **공개 저장소가 아니라 claude.ai 프로젝트 문서**에 보관합니다.
   - 사전 설문: `claude/사전설문_원본_응답.csv` (인터뷰 전 테스터 포함)
   - 인터뷰 직후 설문: `claude/인터뷰후설문_원본_응답.csv`
   인터뷰를 마친 테스터가 생기면 두 문서를 받아 `--map "닉네임=id"` 를 기존 매핑과 함께 모두 넘겨 다시 생성합니다.
   ```
   python3 tools/build_surveys.py 사전설문.xlsx data/surveys.js --post 인터뷰후설문.xlsx --map "<닉네임>=i01" --map "<닉네임>=i03" ...
   ```
   - 현재 매핑: i01=리허설 응답자, i02=테스터 (배우자), i03=수원 이과장, i04=도라에몽, i05=가나다라, i06=폴스타2, i07=망고형, i08=orient(화면 표시는 Orient), i09=만두, i10=EH연, i11=채원, i12=경기북부G파주주민, i13=아반뗀라인(사전 설문 닉네임은 경기아반뗀라인 — 두 닉네임 모두 --map), i14=경기양주욱이(사전 설문 닉네임은 "경기 양주 욱이" — 두 닉네임 모두 --map), i15=이웃집, i16=커트라인, i17=깡쓰(인터뷰 후 설문 닉네임은 "깡미" — 두 닉네임 모두 --map), i18=나우티즈, i19=규야, i20=jinhyuk21c, i21=스포일러. 원문에 테스터 이름이 나오면 "OO 님"으로 바꿉니다. 닉네임에 실명이 들어간 경우 이 파일에 적지 않습니다.
   - 응답자가 누구인지 불확실하면 추정해서 연결하지 말고 사용자에게 확인합니다.
   - 생성 시 닉네임은 빠지고 나이는 연령대, 지역은 시·군·구까지만 남습니다. 인터뷰 전 테스터의 응답은 절대 저장소에 넣지 않습니다.
   - 기능은 12개입니다. 주행일지(drive_log)와 운전점수(drive_score), AI 사고분석(ai_analysis)과 예상 수리비(repair)는 따로 나눠 씁니다 — 인터뷰 요약의 features에도 각각 한 줄씩(언급이 없으면 넣지 않음). 설문 '주행 일지'→drive_log, '운전 점수'→drive_score, '사고 났을 때, 알아서'→ai_analysis로 연결되고, 예상 수리비는 같은 문항에 묶여 있어 위반 신고처럼 인터뷰 반응 점수로 표시합니다.
   - 위반 신고는 기존 설문에서 '사고 났을 때, 알아서' 문항에 묶여 있어, 설문 점수 대신 인터뷰 반응 점수(긍정 5·조건부/중립 3·부정 1)로 표시합니다. 사용자가 다음 인터뷰부터 위반 신고 선호도를 따로 묻기로 했으므로, 인터뷰 후 설문에 해당 문항이 생기면 overview.js `SURVEY_MENU_MAP`에 그 문항 이름(괄호 앞부분)을 `["report"]`로 추가합니다. 그러면 점수가 설문 기준으로 자동 전환됩니다(기존 응답자는 문항이 없으니 새 응답자만 집계됨 — 화면 설명도 함께 확인).
   - 인터뷰 후 설문은 메인 '인터뷰 후 설문' 섹션(사용 의향·빈도·기능 관심도 사전 대비 변화)에 자동 집계됩니다. 필요하면 overview.js findings 문구도 갱신합니다.
5. `data/overview.js` 갱신:
   - `OVERVIEW`: `updated`, `scope`, `summary`, `conclusions`(핵심 결론 3~5개, 근거 칩, `voices`: 근거가 되는 테스터 발언 `{ iv, about, text, find }` — text는 원문 그대로 짧게, 생략은 '…', find는 원문에 있는 고유 문구), `decisions`(결정 필요 Top 3), `findings`(근거 수치 포함), `userTypes.members`, `opportunities`(`{ key, text }`, key는 FEATURES key 또는 "general"), `betaChecks`
   - `VERDICTS`: 기능별 판정 배지(keep 유지 / improve 개선 / review 재검토) + 한 줄 결론 + 근거. 인터뷰가 늘면 근거 수치와 판정을 다시 검토합니다.
   - `AI_EXPECT`: 새 인터뷰에서 AI 기대 질문 답변을 찾아 `people`에 `{ iv, summary, themes, quotes:[{text, find}] }` 추가(find는 원문 확인), 필요하면 `themes`·`conclusions` 갱신. 질문하지 않았으면 `notAsked`에.
   기능별 반응 분포·써본 뒤 관심도·통계·기준선 표는 interviews.js·surveys.js에서 자동 계산되므로 손댈 필요 없습니다.

## 전체 요약 화면 구성 (탭)
요약(숫자 3개·핵심 결론·기능 판정[기능별 점수 = 인터뷰 직후 설문 관심도 평균, 자동 계산]·결정 필요) / 기능별 분석(판정·한 줄 결론·반응 분포·써본 뒤 관심도, 제목 클릭으로 정렬[모바일은 정렬 버튼], 행을 누르면 기능별 정리 페이지 `#/f/<key>`로 이동) / 아이디어/제안(기능별로 묶은 종합 제안[OVERVIEW.opportunities의 key] + 테스터 제안[interviews.js features.suggestion], 기능 필터) / 사용자 유형·설문(유형 카드 → 유형별 서비스 선호도[사용 의향·기능 관심도·써본 뒤 변화·빈도 + 기능×그룹 히트맵, 묶음 보기(overview.js `userGroups`)/유형별 보기 전환, 자동 계산 · 해석 문장 `typePrefNote`는 인터뷰가 늘면 수치 확인 후 갱신] → 인터뷰 후 설문) / AI 기대(인터뷰 질문 'AI 서비스를 제공한다면 어떤 기대?' 답변 모음: 종합 결론·비슷한 기대 묶음·인터뷰이별 답변, data/overview.js `AI_EXPECT`) / 참고 자료(핵심 발견 전문·기획 반영 후보·베타 확인·기준선).
기능별 정리 페이지(`#/f/<key>`, assets/app.js `renderFeature`): 숫자 3개(본 인터뷰 긍정 수·설문 관심도 사전→사후·제안 수) → 판정(근거 펼침) → [정리 내용] → 제안(종합·테스터) → 테스터별 반응 표(반응 필터, 발언 클릭 시 원문 이동) → 설문 관심도 분포. 숫자·표·설문은 자동 계산이고, 핵심 결론·용도 묶음·우려/요청·추가 묶음·표 문구 덮어쓰기는 overview.js `FEATURE_PAGES[key]`에 적은 기능만 나옵니다(현재 ai_analysis·repair). 인터뷰가 늘면 `FEATURE_PAGES`의 인원 수·이름 목록·rows도 함께 갱신합니다.
상단 '본 인터뷰만 보기' 토글(기본 꺼짐)은 리허설을 빼고 자동 집계 부분만 다시 계산합니다.
6. `node tools/crypt.js enc` 로 암호화 → 로컬 확인 → 커밋·푸시 (main). assets·data 파일을 고치면 index.html의 `?v=` 값을 바꿔 캐시를 갱신합니다(gate.js 의 ?v= 값이 데이터·앱 파일에도 그대로 쓰임).

## 모집 기준 · 인터뷰 일정 (좌측 '전체 요약 분석' 아래 버튼)
- 모집 기준 `#/recruit` (assets/app.js `renderRecruit`): 내용은 overview.js `RECRUIT`(체험단 지원자 분석 PDF 기준 — 지원자 구성·테스터 조건·선정 방식·4개 타깃·진행 방식·분석 계획). 맨 아래 '실제 인터뷰 참여자 구성'은 surveys.js 사전 설문에서 자동 집계(조건별 해당 수·조건 밖 인원).
- 인터뷰 일정 `#/schedule` (`renderSchedule`): interviews.js의 date·time으로 월별 달력과 날짜별 목록을 자동으로 그림. 손댈 데이터 없음.

## 프로토타입 사용 기록 (data/usage.js)
- 인터뷰 중 프로토타입에서 누른 기록 엑셀(시트 '테스트_세션' + '<닉네임>_상세기록', 원본은 .private/ 에만 두고 커밋하지 않음)을 `python3 tools/build_usage.py <기록.xlsx> data/usage.js --map "<기록상 이름>=<interviews.js 이름>" --other-device i02` 로 변환합니다. i10은 기록상 이름이 달라 --map이 필요합니다(이름은 저장소에 적지 않음 — 모르면 사용자에게 확인). 테스터(배우자, i02)만 다른 기기, 나머지는 같은 아이폰입니다.
- 진행자 시연 조작은 빼고, 20분 넘게 기록이 끊기면 그 뒤를 잘라냅니다. 화면 → 기능 매핑과 '깊이 들어간 화면' 목록은 build_usage.py `FEAT`·`DEEP`, app.js `UDEEP`에 있습니다.
- 화면: 요약 탭 '프로토타입 사용 기록'(app.js `ovUsage`: 숫자 3개·발견 카드·기능별 표, '본 인터뷰만 보기' 반영)과 기능별 정리 페이지의 같은 이름 섹션(`fpUsage`). 해석 문구는 overview.js `USAGE_NOTES`(수치는 21명 기준으로 적었으니 기록이 바뀌면 표 숫자와 맞춰 갱신).
- 해석 주의: 진행자 안내 순서대로 봐서 도달·머문 시간은 관심도가 아님. '내가 가본 곳'은 인터뷰 끝에 안내하고 이어서 설문을 해 머문 시간이 길게 잡힘(관심도 아님). 5~7분만 쓴 4명은 관심도가 낮았던 것으로 봄(사용자 확인).
- crypt.js `CORE`에 usage.js 포함.

## 원문 수정 반영 (Word 정리본 → 반영)
- 사이트 안 원문 편집 기능은 사용자 요청으로 제거했습니다(다시 넣지 않음).
- 사용자가 인터뷰별 Word 정리본(`iNN_닉네임_정리본.docx`, '화자 / 시간' 줄 + 내용)을 주면 pandoc으로 텍스트를 뽑아 수정본 JSON(`{format:"fine-transcript-edits", interviews:{id:{name, turns:[{s,t,x}]}}}`)으로 만든 뒤 `node tools/apply_edits.js <파일> --dry` → 실명·개인정보 확인 → 반영 → '찾지 못한 인용 문구'의 find/sfind와 인용 text를 수정된 원문에 맞게 고침 → 의미가 달라진 곳은 요약도 보정 → 암호화·?v= 갱신·커밋. 시간이 빈 발화는 앞 발화 시간으로 채웁니다.
- 원문 정리 규칙: 발화 중간 괄호 안의 짧은 말 `(네)`는 그 발화를 듣던 상대방(주로 진행자)이 한 맞장구·대답입니다. 원문 화면에서 회색으로 표시되며(app.js `asideMark`), 요약에서 테스터 발언으로 옮기지 않습니다.

## 인터뷰 요약 화면 구성 (순서 유지)
한눈에 보기(헤드라인·좋았던/쓰지 않을 기능·기능별 반응 띠) → 핵심 인사이트(insights) → 인상적인 발언 → 기능별 반응 → 종합 평가 → 프로필(앞 4개만, 더 보기) → 설문(탭: 인터뷰 설문[기본] / 사전 설문) → 기준선(접힘).
'내려받기'는 같은 순서로 Word(.docx)를 만들며, '요약 + 원문'은 원문을 부록으로 붙입니다. 데이터만 추가하면 자동 반영됩니다.

## 검색
- 상단 검색은 요약·분석 데이터와 전체 원문을 함께 찾습니다. 질문 문장에서 기능명·의도(아이디어/불편/긍정/부정/발언)·키워드를 뽑아 점수화합니다(assets/app.js).
- 기능 인식은 `FEATURES[].core`(기능 이름, 녹취 오인식 표기 포함)와 `aliases`(관련어)로 합니다. 새 오인식 표기나 관련어가 나오면 여기에 추가합니다.
- 기능 명칭: '가치봄'(같이 봄 아님). 원문은 녹취 그대로 두고, 요약·분석·화면 문구에서만 '가치봄'으로 씁니다.

## 반드시 지킬 것
- **실명 표기:** 진행자(인터뷰를 진행한 팀원)는 "진행자"로, 그 외 실명은 성만 남기고 이름은 OO (예: 홍길동 부장 → 홍OO 부장). 닉네임(도라에몽 등)과 이미 성만 있는 호칭(수원 이과장)은 그대로.
- **진행 방식에 대한 코멘트(진행자 평가, 질문 순서·유도 질문 지적 등)는 사이트에 넣지 않습니다.** 요약과 분석은 테스터의 경험·반응·인사이트만.
- 사용자가 '비교는 나중에'라고 하면 개별 요약에는 다른 인터뷰이와의 비교를 넣지 않습니다. 비교·종합은 overview.js 에서만.
- 저장소는 공개(public) 상태입니다. 실명 치환표는 저장소에 두지 않습니다(이 파일에도 실명을 쓰지 않습니다). 차량번호·전화번호 같은 개인정보가 원문에 있으면 마스킹합니다.
- 요약 문체: 한국어, 간결한 서술형. 테스터 발언 인용은 원문 그대로 짧게.
