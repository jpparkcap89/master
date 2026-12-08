# 대한민국 수석교사 (Korea Master Teachers)

> 교사 곁에 수석교사가 있습니다. — 수업을 잇다, 배움을 잇다, 미래를 열다.

수석교사 제도를 알리고, 전국 수석교사의 수업·연구·성장 지원 경험을 모아 나누는 열린 교육 플랫폼입니다.
공식 대표기관의 승인 여부가 확인되기 전까지 **독립적인 교육 정보 공유 플랫폼**으로 운영합니다.

- 서비스 주소(예정): https://www.masterteacher.kr
- 임시 주소: https://jpparkcap89.github.io/master/

## 구조
| 영역 | 기술 | 위치 |
|---|---|---|
| 공개 화면 | HTML/CSS/JS 정적 멀티페이지, GitHub Pages | `index.html`, `pages/`, `assets/` |
| 서버 | Google Apps Script 웹앱 | `backend/` (GitHub Pages에는 올라가지 않음) |
| 데이터 | Google Sheets (비공개) | `docs/데이터_사전.md` |
| 첨부 | Google Drive 공개/비공개 폴더 | `setup()` 이 생성 |

```
index.html, 404.html, CNAME, robots.txt, sitemap.xml
pages/         메뉴 8개 + 상세(post) + 통합 검색 + 관리자 + 개인정보처리방침·약관
assets/css/    theme.css(디자인 토큰) components.css lucian.css
assets/js/     config.js(공개 설정) taxonomy.js(메뉴·분류) api.js app.js lucian.js admin.js
assets/data/   sample-data.json (API 미연결 시 보여 주는 "예시" 데이터)
backend/       Code.gs Auth.gs Database.gs Posts.gs Admin.gs Taxonomy.gs appsscript.json
tools/         build-pages.mjs (공통 머리글·바닥글로 HTML 생성)
tests/         backend.test.js(모의 GAS) e2e.js(브라우저)
docs/          설치_배포_가이드 · 관리자_운영_매뉴얼 · 데이터_사전 · 테스트_결과
```

## 처음 설정
**`docs/설치_배포_가이드.md`** 를 순서대로 따라 하세요. 요약:
1. 스프레드시트 Apps Script에 `backend/` 파일 붙여넣기 → `setup()` 실행 → 스크립트 속성 `SUPER_ADMIN_EMAILS`
2. OAuth 클라이언트 ID 만들기 → `config.js` 와 스크립트 속성 `GOOGLE_CLIENT_ID`
3. 웹앱 "배포 관리 > 새 버전"으로 재배포 (주소 유지)
4. DNS 설정 후 GitHub Pages Custom domain 입력 → Enforce HTTPS

## 고치는 방법
- 메뉴·분류 변경: `assets/js/taxonomy.js` 수정 → `node tools/build-pages.mjs` → 생성된 HTML과 `backend/Taxonomy.gs` 함께 커밋(그리고 GAS에 Taxonomy.gs 다시 붙여넣기)
- 공통 머리글·바닥글·메뉴 소개 문구: `tools/build-pages.mjs` 수정 후 같은 명령
- 색·글꼴: `assets/css/theme.css`
- 로컬 미리보기: `python3 -m http.server 8080` → http://localhost:8080
- 테스트: `node --test tests/backend.test.js`, `node tests/e2e.js`

## 보안 원칙
- GitHub에는 공개 가능한 코드만. 비밀값은 GAS 스크립트 속성에만.
- 권한은 서버가 요청마다 확인. 화면에서 메뉴를 숨기는 것은 보안 수단이 아님.
- 사용자 입력은 HTML로 해석하지 않음(제한된 마크다운만), 링크는 http/https/mailto만 허용.

## 디자인
- CAP89 스타일(cap89-style 스킬)의 구성 원칙 + 작업 지시서 색상(미색 배경 #F8FAF7, 네이비 #254C67, 민트·피치·라벤더·블루 파스텔), Noto Sans KR
- 인터랙션 일부는 Lucian UX/UI Prompt(MIT) 요소를 이식 — `THIRD_PARTY_NOTICES.md`
