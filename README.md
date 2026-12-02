# Webapp — 매일 웹앱 3종 아카이브

매일 3개씩 만드는 웹앱을 날짜별로 쌓는 정적 사이트입니다.
허브 · 포트폴리오 · 체험단 대시보드는 **숫자 PIN 잠금** 뒤에 있고, 목록 데이터는 암호화된 파일로만 저장소에 들어갑니다.

- 허브: <https://paradevlab7-cmyk.github.io/Webapp/>
- 앱 경로: `apps/YYYY-MM-DD/{slug}/` — 개별 앱은 잠금 없이 바로 열립니다.
- 포트폴리오: <https://paradevlab7-cmyk.github.io/Webapp/portfolio/>
- 체험단 대시보드: <https://paradevlab7-cmyk.github.io/Webapp/perks/>

## 잠금 · 암호화 (2026-12-02 적용)

| 파일 | 역할 |
|---|---|
| `lock.js` | 공용 잠금 모듈. PBKDF2-SHA256(600,000회) → AES-256-GCM, 브라우저 `crypto.subtle` 만 사용(외부 라이브러리 0) |
| `hub.enc.json` | 허브의 날짜별 앱 목록 암호문 (`index.html` 골격만 공개) |
| `portfolio/apps.enc.json` | 포트폴리오 앱 목록 암호문 |
| `perks/data.enc.json` | 체험단·설문 누적 데이터 암호문 |

- 잠금을 풀면 같은 출처(`paradevlab7-cmyk.github.io`)의 `/perks/` · `/portfolio/` 도 추가 입력 없이 열립니다(세션 키를 `sessionStorage` 에 보관, '이 브라우저에서 기억하기'를 체크하면 `localStorage`).
- 상단 **🔒 잠금** 버튼을 누르면 저장된 키를 지우고 즉시 다시 잠깁니다.
- 잠긴 상태에서는 암호문만 내려받고, 앱 목록·참여 내역은 DOM 에 존재하지 않습니다.
- 평문 데이터 파일(`apps.json`, `data.json`)은 저장소에 두지 않습니다. 암호화는 작업 환경의 PIN 설정 파일을 읽어 스크립트로 수행합니다.

```
/  index.html            허브 골격(잠금 화면 + 복호화 후 목록 렌더)
   hub.enc.json          허브 데이터 암호문
   lock.js               공용 PIN 잠금 모듈
   .nojekyll
   README.md
   portfolio/            portfolio/index.html · styles.css · app.js · apps.enc.json
   perks/                perks/index.html · styles.css · app.js · data.enc.json
   apps/YYYY-MM-DD/{slug}/index.html
```

## 새 날짜 추가

1. `apps/YYYY-MM-DD/{slug}/index.html` 에 앱 배치 (순수 HTML/CSS/JS 단일 파일, 외부 CDN 없음)
2. `apps/YYYY-MM-DD/index.html` 에 그날 3종 목록 페이지 배치
3. 허브 데이터(평문 마스터)의 `days` 배열 **맨 앞**에 `{date, badge, note, apps:[{href,variant,style,icon,name,tagline}]}` 를 추가하고 `totalApps`·`totalDays` 를 갱신
4. 포트폴리오 데이터(평문 마스터)의 `apps` 배열 **맨 앞**에 새 앱 3종을 추가하고 `meta.updated` 갱신
5. `python3 encrypt_webapp.py` (평문 마스터 → `hub.enc.json` · `portfolio/apps.enc.json` 암호문 생성)
6. 체험단 데이터는 `build_data.py` 가 평문 마스터를 만든 뒤 자동으로 `perks/data.enc.json` 까지 암호화한다
7. 커밋·푸시 — 평문 JSON 이 커밋에 섞이지 않았는지 `git status` 로 확인

GitHub Pages는 `main` 브랜치 루트를 그대로 서빙합니다(Jekyll 미사용, `.nojekyll` 있음). 빌드·Actions 설정은 필요 없습니다.

## 포트폴리오 항목 형식

```json
{
  "slug": "sleep-timer",
  "name": "수면 타이머",
  "date": "2026-11-24",
  "category": "util",
  "icon": "⏰",
  "accent": "#5ee9a6",
  "summary": "한 줄 소개 (카드에 표시)",
  "description": "상세 모달에 표시할 2~3문장 설명",
  "features": ["핵심 기능 1", "핵심 기능 2"],
  "tags": ["태그1", "태그2"],
  "url": "https://paradevlab7-cmyk.github.io/Webapp/apps/2026-11-24/sleep-timer/",
  "path": "apps/2026-11-24/sleep-timer/"
}
```

- `category` 는 `categories` 에 선언된 `util`(실용·계산) / `game`(게임·두뇌) / `finance`(금융·생산성) / `life`(일상·도구) 중 하나.
- `date` 는 `YYYY-MM-DD`. 통계(총 앱·누적 일수·연속 일수·카테고리 수·최근 업데이트)는 모두 이 데이터에서 자동 계산됩니다.

## 보기 방식 (리스트 / 그리드)

- 포트폴리오 툴바의 `리스트 | 그리드` 세그먼트(`.seg`, `#layoutToggle`)와 허브의 스위치(`.viewswitch`)로 보기 방식을 바꿉니다. 선택은 `portfolio:layout:v1` / `hub:layout:v1` 에 저장됩니다.
- **그리드**는 아이콘과 앱명만 노출하는 런처 타일입니다. `html[data-layout]` 속성으로 CSS가 전환되므로 카드 마크업은 하나만 유지합니다. 카드에 정보를 추가할 때는 그리드에서 숨길 요소를 `html[data-layout="grid"]` 규칙에 함께 넣으세요.
- 포트폴리오의 `날짜별` 그룹 토글(`portfolio:view:v1`)과 조합해도 동작합니다.
