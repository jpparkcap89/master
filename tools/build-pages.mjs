// =========================================================
// 정적 페이지 생성기
// 사용법: node tools/build-pages.mjs
// - 공통 머리글·바닥글·메뉴를 모든 HTML에 정적으로 넣어 직접 URL 접속, 새로고침, 검색엔진 노출을 보장합니다.
// - 메뉴·분류를 바꾸려면 assets/js/taxonomy.js 를 고친 뒤 이 스크립트를 다시 실행하세요.
// - 생성 결과(index.html, pages/*.html, 404.html, sitemap.xml)는 그대로 커밋합니다.
// =========================================================
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const TX = require('../assets/js/taxonomy.js');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://www.masterteacher.kr';
const VERSION = '20261228c';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  logo: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Z"/><path d="M12 6.5v13"/><path d="M15.5 9.5c.8-1.6 2.2-2.4 3.5-2.5-.1 1.6-1 3-2.6 3.6"/></svg>'
};

// ---------------- 공통 레이아웃 ----------------
function header(b, active) {
  const gnb = TX.SECTIONS.map((s) => `
        <li class="gnb-item">
          <a class="gnb-link" href="${b}pages/${s.page}"${active === s.key ? ' aria-current="page"' : ''}>${esc(s.title)}</a>
          <ul class="gnb-sub">
${s.cats.map((c) => `            <li><a href="${b}pages/${s.page}?category=${c.id}#archive">${esc(c.name)}</a></li>`).join('\n')}
          </ul>
        </li>`).join('');
  const mobile = TX.SECTIONS.map((s) => `
        <li class="m-group">
          <div class="m-row"><a href="${b}pages/${s.page}"${active === s.key ? ' aria-current="page"' : ''}><span aria-hidden="true">${s.emoji}</span> ${esc(s.title)}</a>
          <button type="button" class="m-expand" aria-expanded="false" aria-controls="m-${s.key}" aria-label="${esc(s.title)} 하위 메뉴">${ICON.chev}</button></div>
          <ul class="m-sub" id="m-${s.key}" hidden>
${s.cats.map((c) => `            <li><a href="${b}pages/${s.page}?category=${c.id}#archive">${esc(c.name)}</a></li>`).join('\n')}
          </ul>
        </li>`).join('');
  return `<a class="skip-link" href="#main">본문 바로가기</a>
<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="${b}index.html" aria-label="대한민국 수석교사 홈">
      <span class="brand-mark">${ICON.logo}</span>
      <span class="brand-text"><span class="brand-name" data-app-name>대한민국 수석교사</span><span class="brand-sub">Korea Master Teachers</span></span>
    </a>
    <nav class="gnb" aria-label="주 메뉴">
      <ul>${gnb}
      </ul>
    </nav>
    <div class="header-tools">
      <button type="button" class="icon-btn search-toggle" aria-expanded="false" aria-controls="header-search" aria-label="통합 검색 열기">${ICON.search}</button>
      <a class="btn btn-ghost btn-sm btn-login" href="${b}pages/admin.html">${ICON.user.replace('<svg', '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"')}<span class="label">로그인</span><span class="sr-only">(관리자)</span></a>
      <button type="button" class="icon-btn menu-toggle" aria-expanded="false" aria-controls="mobile-nav" aria-label="메뉴 열기">${ICON.menu}</button>
    </div>
  </div>
  <div class="header-search" id="header-search" hidden>
    <form class="container" action="${b}pages/search.html" method="get" role="search">
      <label class="sr-only" for="hq">사이트 전체 검색</label>
      <div class="search-field" style="flex:1">${ICON.search}<input class="input" id="hq" name="q" type="search" placeholder="수업 자료, 연구, 공지 등을 검색해 보세요" autocomplete="off"></div>
      <button class="btn btn-primary" type="submit">검색</button>
    </form>
  </div>
  <nav class="mobile-nav" id="mobile-nav" aria-label="모바일 메뉴" hidden>
    <ul class="container">${mobile}
      <li class="m-group"><div class="m-row"><a href="${b}pages/search.html"><span aria-hidden="true">🔎</span> 통합 검색</a></div></li>
    </ul>
  </nav>
</header>`;
}

function footer(b) {
  return `<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div>
        <h2><span data-app-name>대한민국 수석교사</span></h2>
        <p><strong>교사 곁에 수석교사가 있습니다.</strong><br>수업을 잇다, 배움을 잇다, 미래를 열다.</p>
        <p style="margin-top:10px">운영 주체: <span>운영자 확정 전(임시)</span><br>
        이 사이트는 공식 대표기관의 승인 여부가 확인되기 전까지 <strong>독립적인 교육 정보 공유 플랫폼</strong>으로 운영됩니다.</p>
        <p style="margin-top:6px">문의: <span data-contact>문의처 확정 전</span></p>
      </div>
      <div>
        <h2>바로가기</h2>
        <ul>
          <li><a href="${b}pages/about.html">수석교사 소개</a></li>
          <li><a href="${b}pages/lessons.html">수업 나눔</a></li>
          <li><a href="${b}pages/become.html">수석교사 되기</a></li>
          <li><a href="${b}pages/community.html?category=community.notice#archive">공지사항</a></li>
        </ul>
      </div>
      <div>
        <h2>관련 기관</h2>
        <ul>
          <li><a href="https://www.moe.go.kr" target="_blank" rel="noopener noreferrer">교육부<span class="sr-only"> (새 창)</span></a></li>
          <li><a href="https://www.law.go.kr" target="_blank" rel="noopener noreferrer">국가법령정보센터<span class="sr-only"> (새 창)</span></a></li>
          <li><a href="https://www.kice.re.kr" target="_blank" rel="noopener noreferrer">한국교육과정평가원<span class="sr-only"> (새 창)</span></a></li>
          <li><a href="https://www.keris.or.kr" target="_blank" rel="noopener noreferrer">한국교육학술정보원<span class="sr-only"> (새 창)</span></a></li>
        </ul>
      </div>
    </div>
    <div class="footer-legal">
      <a href="${b}pages/privacy.html">개인정보처리방침</a>
      <a href="${b}pages/terms.html">이용약관</a>
      <a href="${b}pages/terms.html#copyright">저작권 정책</a>
      <a href="${b}pages/terms.html#oss">오픈소스 고지</a>
    </div>
    <p class="copyright">© 2026 <span data-app-name>대한민국 수석교사</span>. 게시 자료의 저작권은 각 작성자와 발행기관에 있습니다.</p>
  </div>
</footer>`;
}

function layout({ file, title, desc, b, active, bodyAttrs = '', main, scripts = [] }) {
  const canonical = SITE + '/' + (file === 'index.html' ? '' : file);
  const fullTitle = title ? `${title} | 대한민국 수석교사` : '대한민국 수석교사 | 교사 곁에 수석교사가 있습니다';
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="대한민국 수석교사">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="ko_KR">
<meta name="theme-color" content="#254C67">
<link rel="icon" href="${b}assets/images/favicon.svg" type="image/svg+xml">
${bodyAttrs.includes('data-page="home"') ? `<script>/* 홈 등장 효과: 이 탭의 첫 접속이거나 새로고침일 때만 재생 */(function(){var k='mt_home_seen',seen=false,n;try{seen=!!sessionStorage.getItem(k);sessionStorage.setItem(k,'1')}catch(e){}n=(performance.getEntriesByType('navigation')[0]||{}).type;if(!seen||n==='reload')document.documentElement.classList.add('mt-enter')})()</script>\n` : ''}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="${b}assets/css/theme.css?v=${VERSION}">
<link rel="stylesheet" href="${b}assets/css/components.css?v=${VERSION}">
<link rel="stylesheet" href="${b}assets/css/lucian.css?v=${VERSION}">
</head>
<body ${bodyAttrs}>
${header(b, active)}
<main id="main" tabindex="-1">
${main}
</main>
${footer(b)}
<script src="${b}assets/js/config.js?v=${VERSION}"></script>
<script src="${b}assets/js/taxonomy.js?v=${VERSION}"></script>
<script src="${b}assets/js/api.js?v=${VERSION}"></script>
<script src="${b}assets/js/lucian.js?v=${VERSION}"></script>
<script src="${b}assets/js/app.js?v=${VERSION}"></script>
${scripts.map((s) => `<script src="${b}${s}?v=${VERSION}"></script>`).join('\n')}
</body>
</html>
`;
}

function pageHero(b, crumbs, eyebrow, title, desc) {
  return `<section class="page-hero">
  <span class="blob b1" aria-hidden="true"></span><span class="blob b2" aria-hidden="true"></span>
  <div class="container">
    <nav class="breadcrumb" aria-label="현재 위치"><ol>
      <li><a href="${b}index.html">홈</a></li>
${crumbs.map((c, i) => i === crumbs.length - 1 ? `      <li aria-current="page">${esc(c[0])}</li>` : `      <li><a href="${c[1]}">${esc(c[0])}</a></li>`).join('\n')}
    </ol></nav>
    <span class="eyebrow">${esc(eyebrow)}</span>
    <h1 class="page-title">${title}</h1>
    <p class="page-desc">${desc}</p>
  </div>
</section>`;
}

function archive(s) {
  const opt = (label) => `<option value="">${label}</option>`;
  return `<section class="section" id="archive" aria-labelledby="archive-h">
  <div class="container">
    <div class="section-head"><div><span class="eyebrow">ARCHIVE</span><h2 id="archive-h" class="section-title">📂 ${esc(s.title)} 자료실</h2>
    <p class="section-desc">분류를 고르거나 검색어·지역·학교급·교과·연도로 좁혀 보세요. 필터를 바꾸면 주소가 함께 바뀌어 그대로 공유할 수 있습니다.</p></div></div>
    <div data-sample-notice hidden style="margin-bottom:14px"></div>
    <div id="cat-tabs" class="cat-tabs" role="tablist" aria-label="${esc(s.title)} 분류"></div>
    <form id="filter-form" class="filter-bar" role="search" aria-label="${esc(s.title)} 자료 검색">
      <div class="field field-q"><label for="f-q">검색어</label><div class="search-field">${ICON.search}<input class="input" id="f-q" name="q" type="search" placeholder="제목, 내용, 태그"></div></div>
      <div class="field"><label for="f-region">지역</label><select class="select" id="f-region" name="region">${opt('전체 지역')}</select></div>
      <div class="field"><label for="f-level">학교급</label><select class="select" id="f-level" name="schoolLevel">${opt('전체 학교급')}</select></div>
      <div class="field"><label for="f-subject">교과</label><select class="select" id="f-subject" name="subject">${opt('전체 교과')}</select></div>
      <div class="field"><label for="f-year">연도</label><select class="select" id="f-year" name="year">${opt('전체 연도')}</select></div>
      <div class="field" style="flex-direction:row;gap:6px"><button class="btn btn-primary" type="submit">검색</button><button class="btn btn-ghost" type="reset">초기화</button></div>
    </form>
    <div class="list-toolbar">
      <p id="result-count" class="result-count" aria-live="polite"></p>
      <div style="display:flex;align-items:center;gap:8px"><label for="sort" class="result-count">정렬</label>
      <select id="sort" class="select" style="width:auto;min-height:40px"><option value="latest">최신순</option><option value="oldest">오래된순</option><option value="title">제목순</option></select></div>
    </div>
    <div id="list" class="card-grid" role="tabpanel" aria-labelledby="archive-h"></div>
    <div id="pager"></div>
  </div>
</section>`;
}

// ---------------- 섹션별 소개 영역 ----------------
const LAW = {
  edu: 'https://www.law.go.kr/%EB%B2%95%EB%A0%B9/%EC%B4%88%C2%B7%EC%A4%91%EB%93%B1%EA%B5%90%EC%9C%A1%EB%B2%95',
  civil: 'https://www.law.go.kr/%EB%B2%95%EB%A0%B9/%EA%B5%90%EC%9C%A1%EA%B3%B5%EB%AC%B4%EC%9B%90%EB%B2%95',
  qual: 'https://www.law.go.kr/%EB%B2%95%EB%A0%B9/%EA%B5%90%EC%9B%90%EC%9E%90%EA%B2%A9%EA%B2%80%EC%A0%95%EB%A0%B9'
};
const ext = (href, text) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}<span class="sr-only"> (새 창)</span></a>`;
const VERIFY_NOTE = `<div class="notice-bar info" role="note" style="margin-top:20px"><span aria-hidden="true">ℹ️</span><span>제도·법령 설명은 이해를 돕기 위한 요약입니다. 법령은 개정될 수 있고 시·도별 운영 방식이 다르므로 <strong>반드시 국가법령정보센터 원문과 시·도교육청 공고</strong>를 확인하세요. 운영자가 원문 대조 후 최종 확인일을 기록합니다. (최종 확인일: 운영자 확인 전)</span></div>`;

const INTRO = {
  about: (b) => `<section class="section" aria-labelledby="h-history"><div class="container">
  <div class="split-2">
    <div>
      <span class="eyebrow">HISTORY</span><h2 id="h-history" class="section-title">🕰️ 제도 도입 배경과 역사</h2>
      <p class="section-desc" style="margin-bottom:20px">수석교사제는 <strong>수업 전문성을 갖춘 교사가 승진 경로로 떠나지 않고 교실에 남아</strong> 동료 교사의 수업과 연구를 지원하도록 마련된 제도입니다. 관리직(교장·교감)과 구별되는 <strong>교수(敎授) 중심의 경력 경로</strong>를 만든다는 데 의미가 있습니다.</p>
      <ol class="timeline">
        <li><span class="y">2008년</span><p>수석교사제 시범 운영 시작</p></li>
        <li><span class="y">2011년</span><p>「초·중등교육법」 개정으로 수석교사의 법적 근거 마련</p></li>
        <li><span class="y">2012년</span><p>개정 법령 시행과 함께 제도 본격 운영</p></li>
        <li><span class="y">현재</span><p>시·도교육청별 선발·배치·지원 방식에 따라 운영 (지역별 차이 있음)</p></li>
      </ol>
    </div>
    <div>
      <span class="eyebrow">ROLE</span><h2 class="section-title">🧑‍🏫 역할과 책무</h2>
      <p class="section-desc" style="margin-bottom:20px">「초·중등교육법」은 수석교사가 <strong>“교사의 교수·연구 활동을 지원하며, 학생을 교육한다”</strong>고 정하고 있습니다.</p>
      <div class="info-grid cols-2">
        <div class="info-card tone-mint"><h3>📖 수업 전문성 지원</h3><p>수업 공개, 수업 컨설팅, 교수·학습 자료 개발과 보급</p></div>
        <div class="info-card tone-peach"><h3>🌱 동료 교사 성장</h3><p>신규·저경력 교사 멘토링, 전문적 학습공동체 운영 지원</p></div>
        <div class="info-card tone-lavender"><h3>🔬 교육 연구</h3><p>교육과정·수업·평가 연구와 현장 적용 사례 공유</p></div>
        <div class="info-card tone-blue"><h3>🎓 학생 교육</h3><p>직접 수업을 담당하며 교실 현장의 실천을 이어 감</p></div>
      </div>
    </div>
  </div>
</div></section>
<section class="section" aria-labelledby="h-compare"><div class="container">
  <span class="eyebrow">COMPARE</span><h2 id="h-compare" class="section-title" style="margin-bottom:16px">⚖️ 교장·교감과 역할 비교</h2>
  <div class="table-wrap"><table class="table">
    <caption>「초·중등교육법」 제20조(교직원의 임무)에 따른 역할 요약</caption>
    <thead><tr><th scope="col">구분</th><th scope="col">법령상 임무(요약)</th><th scope="col">중심 영역</th></tr></thead>
    <tbody>
      <tr><th scope="row">교장</th><td>교무를 통할하고 소속 교직원을 지도·감독하며 학생을 교육</td><td>학교 경영·관리</td></tr>
      <tr><th scope="row">교감</th><td>교장을 보좌하여 교무를 관리하고 학생을 교육 (교장 부재 시 직무 대행)</td><td>교무 관리·지원</td></tr>
      <tr><th scope="row">수석교사</th><td>교사의 교수·연구 활동을 지원하며 학생을 교육</td><td>수업·연구 지원</td></tr>
    </tbody>
  </table></div>
  ${VERIFY_NOTE}
</div></section>
<section class="section" aria-labelledby="h-law"><div class="container">
  <span class="eyebrow">LAW</span><h2 id="h-law" class="section-title" style="margin-bottom:16px">📜 관련 법령 원문</h2>
  <div class="info-grid">
    <div class="info-card"><h3>초·중등교육법</h3><p>수석교사의 임무(제20조)와 자격(제21조) 등</p><p style="margin-top:10px">${ext(LAW.edu, '국가법령정보센터에서 보기')}</p></div>
    <div class="info-card"><h3>교육공무원법</h3><p>수석교사의 임용, 재심사, 우대 등</p><p style="margin-top:10px">${ext(LAW.civil, '국가법령정보센터에서 보기')}</p></div>
    <div class="info-card"><h3>교원자격검정령</h3><p>수석교사 자격 검정 관련 세부 사항</p><p style="margin-top:10px">${ext(LAW.qual, '국가법령정보센터에서 보기')}</p></div>
  </div>
</div></section>
<section class="section" aria-labelledby="h-faq"><div class="container">
  <span class="eyebrow">FAQ</span><h2 id="h-faq" class="section-title" style="margin-bottom:16px">🙋 제도 FAQ</h2>
  <div data-faq><dl>
    <dt>수석교사는 승진한 교사인가요?</dt><dd>수석교사는 교장·교감으로 가는 관리직 승진과 구별되는 경로입니다. 수업과 연구 전문성을 바탕으로 동료 교사를 지원하는 역할을 맡습니다.</dd>
    <dt>수석교사도 직접 수업을 하나요?</dt><dd>네. 법령은 수석교사가 학생을 교육한다고 정하고 있으며, 수업 시수는 시·도와 학교 여건에 따라 경감되어 운영되는 경우가 많습니다. 구체적인 기준은 시·도교육청 지침을 확인하세요.</dd>
    <dt>임기가 정해져 있나요?</dt><dd>관련 법령에 따라 일정 주기로 업적평가와 연수 실적 등을 바탕으로 재심사를 받습니다. 세부 절차는 「교육공무원법」과 시·도 운영 계획을 확인하세요.</dd>
    <dt>우리 학교에도 수석교사가 있나요?</dt><dd>수석교사 배치는 시·도교육청의 선발 규모와 배치 기준에 따라 다릅니다. 전국 수석교사 메뉴의 시·도별 현황과 지역 협의회 안내를 참고하세요.</dd>
    <dt>수석교사에게 수업 컨설팅을 받을 수 있나요?</dt><dd>학교·지역 단위로 수업 나눔과 컨설팅이 운영됩니다. 이 사이트의 온라인 컨설팅 신청은 회원 기능과 함께 2단계에서 열 예정입니다.</dd>
  </dl></div>
  ${VERIFY_NOTE}
</div></section>
<section class="section" aria-labelledby="h-status"><div class="container">
  <span class="eyebrow">STATUS</span><h2 id="h-status" class="section-title" style="margin-bottom:16px">📊 연도별 현황</h2>
  <div id="stats-root"></div>
</div></section>`,

  teachers: (b) => `<section class="section" aria-labelledby="h-regions"><div class="container">
  <span class="eyebrow">REGIONS</span><h2 id="h-regions" class="section-title">🗺️ 17개 시·도별 현황</h2>
  <p class="section-desc" style="margin-bottom:18px">시·도교육청이 공개한 자료를 확인한 지역부터 인원과 기준일을 표시합니다. 확인되지 않은 숫자는 표시하지 않습니다.</p>
  <ul class="region-grid">
${TX.REGIONS.filter((r) => r !== '전국').map((r) => `    <li><strong>${r}</strong><span>현황 확인 중</span><br><a href="${b}pages/teachers.html?region=${encodeURIComponent(r)}#archive">${r} 자료 보기</a></li>`).join('\n')}
  </ul>
</div></section>
<section class="section" aria-labelledby="h-profiles"><div class="container">
  <span class="eyebrow">PROFILES</span><h2 id="h-profiles" class="section-title" style="margin-bottom:16px">🙋 수석교사 프로필</h2>
  <div id="profiles-root"></div>
</div></section>`,

  lessons: () => `<section class="section-tight"><div class="container">
  <div class="info-grid">
    <div class="info-card tone-mint"><h3>🤝 함께 나누는 원칙</h3><p>작성자가 공유를 허락한 자료만 게시하고, 이용 조건을 자료마다 표시합니다.</p></div>
    <div class="info-card tone-peach"><h3>🛡️ 학생 보호</h3><p>학생 얼굴·이름이 담긴 자료는 보호자 동의를 확인하고 필요하면 비식별 처리합니다.</p></div>
    <div class="info-card tone-blue"><h3>🏷️ 쉽게 찾기</h3><p>학교급·교과·연도·태그로 원하는 수업 사례를 바로 찾을 수 있습니다.</p></div>
  </div>
</div></section>`,

  growth: () => `<section class="section" aria-labelledby="h-consult"><div class="container">
  <span class="eyebrow">CONSULTING</span><h2 id="h-consult" class="section-title" style="margin-bottom:18px">🤝 수업 컨설팅은 이렇게 진행됩니다</h2>
  <ol class="steps">
    <li><strong>고민 나누기</strong><p>수업에서 바꾸고 싶은 점과 학생 상황을 함께 정리합니다.</p></li>
    <li><strong>수업 설계</strong><p>지도안과 활동, 평가 계획을 같이 다듬습니다.</p></li>
    <li><strong>수업 보기</strong><p>공개 수업이나 영상으로 학생의 배움을 함께 봅니다.</p></li>
    <li><strong>성찰과 다음 걸음</strong><p>잘된 점과 다음 시도를 정리해 기록으로 남깁니다.</p></li>
  </ol>
  <div class="notice-bar info" role="note" style="margin-top:18px"><span aria-hidden="true">🗓️</span><span>온라인 <strong>컨설팅 신청</strong>은 회원 승인 기능과 함께 2단계에서 엽니다. 상담 내용은 공개 목록에 올라가지 않고 담당자와 권한 있는 관리자만 볼 수 있도록 설계되어 있습니다.</span></div>
</div></section>`,

  research: () => '',

  future: () => `<section class="section-tight"><div class="container">
  <div class="info-grid">
    <div class="info-card tone-lavender"><h3>🔐 개인정보 먼저</h3><p>AI 도구에는 학생 이름·성적 등 개인정보를 입력하지 않습니다.</p></div>
    <div class="info-card tone-blue"><h3>✅ 결과는 교사가 검증</h3><p>AI가 만든 내용은 교사가 사실과 교육적 적절성을 확인한 뒤 사용합니다.</p></div>
    <div class="info-card tone-mint"><h3>🧪 디지털 교육 LAB</h3><p>교사가 만든 웹앱·도구 등록은 2단계에서 심사 절차와 함께 엽니다.</p></div>
  </div>
</div></section>`,

  become: () => `<section class="section" aria-labelledby="h-elig"><div class="container">
  <div class="split-2">
    <div>
      <span class="eyebrow">ELIGIBILITY</span><h2 id="h-elig" class="section-title" style="margin-bottom:16px">✅ 지원 자격</h2>
      <div class="info-card">
        <ul>
          <li>「초·중등교육법」은 수석교사 자격을 <strong>15년 이상의 교육경력(교육전문직원 경력 포함)</strong>을 가지고 교수·연구에 우수한 자격을 갖춘 사람 가운데, 정해진 연수 이수 결과를 바탕으로 교육부장관이 검정·수여하는 자격증을 받도록 정하고 있습니다.</li>
          <li>세부 지원 요건(경력 산정, 현 소속, 제외 대상 등)은 <strong>시·도교육청 선발 공고</strong>마다 다릅니다.</li>
        </ul>
        <p style="margin-top:12px">${ext(LAW.edu, '「초·중등교육법」 원문 보기')}</p>
      </div>
    </div>
    <div>
      <span class="eyebrow">REVIEW</span><h2 class="section-title" style="margin-bottom:16px">🔁 임용 후 재심사</h2>
      <div class="info-card">
        <ul>
          <li>수석교사는 「교육공무원법」에 따라 <strong>일정 주기마다 업적평가와 연수 실적</strong> 등을 바탕으로 재심사를 받습니다.</li>
          <li>법령은 수석교사의 수업 부담 경감과 연구활동 지원, 그리고 재임 중 교장·교감 자격 취득 제한 등을 함께 정하고 있습니다.</li>
        </ul>
        <p style="margin-top:12px">${ext(LAW.civil, '「교육공무원법」 원문 보기')}</p>
      </div>
    </div>
  </div>
</div></section>
<section class="section" aria-labelledby="h-process"><div class="container">
  <span class="eyebrow">PROCESS</span><h2 id="h-process" class="section-title" style="margin-bottom:18px">🧭 일반적인 선발 과정</h2>
  <ol class="steps">
    <li><strong>선발 공고 확인</strong><p>시·도교육청의 선발 계획과 지원 요건을 확인합니다.</p></li>
    <li><strong>지원·서류 제출</strong><p>수업·연구 실적과 활동 계획 등 공고가 요구하는 서류를 냅니다.</p></li>
    <li><strong>심사</strong><p>서류, 수업 관련 평가, 면접 등 시·도가 정한 방식으로 심사합니다.</p></li>
    <li><strong>자격연수</strong><p>선발된 교사는 수석교사 자격연수를 이수합니다.</p></li>
    <li><strong>자격 취득·임용</strong><p>자격을 받고 학교에 배치되어 활동을 시작합니다.</p></li>
  </ol>
  ${VERIFY_NOTE}
</div></section>`,

  community: () => `<section class="section" aria-labelledby="h-cal"><div class="container">
  <div class="split-2">
    <div>
      <span class="eyebrow">CALENDAR</span><h2 id="h-cal" class="section-title" style="margin-bottom:16px">🗓️ 전국 행사·연수 일정</h2>
      <ul class="event-list" id="events-list"></ul>
    </div>
    <div>
      <span class="eyebrow">CONTACT</span><h2 class="section-title" style="margin-bottom:16px">📬 소통 창구</h2>
      <div class="info-card">
        <p>공지사항, 지역 소식, 공동 연구, 정책 제안 자료를 아래 자료실에서 볼 수 있습니다.</p>
        <p style="margin-top:8px">공개 댓글은 1단계에서 운영하지 않습니다. 의견은 문의처로 보내 주세요: <span data-contact>문의처 확정 전</span></p>
      </div>
    </div>
  </div>
</div></section>`
};

// ---------------- 페이지 목록 ----------------
const pages = [];

// 메인
pages.push({
  file: 'index.html', b: '', title: '', bodyAttrs: 'data-page="home"',
  desc: '교사 곁에 수석교사가 있습니다. 전국 수석교사의 수업·연구·성장 지원 사례를 모으고 나누는 열린 교육 플랫폼입니다.',
  main: `<section class="hero">
  <span class="blob b1" aria-hidden="true"></span><span class="blob b2" aria-hidden="true"></span><span class="blob b3" aria-hidden="true"></span>
  <div class="container hero-grid">
    <div>
      <span class="eyebrow-pill">✨ 수업을 잇다, 배움을 잇다, 미래를 열다</span>
      <h1><span class="mte-ln"><span>교사 곁에</span></span><br><span class="mte-ln"><span class="grad-text">수석교사가 있습니다.</span></span></h1>
      <p class="hero-lead">수석교사 제도를 바르게 알리고, 전국 수석교사의 <strong>수업과 연구, 동료 교사 지원 경험</strong>을 모아 모든 교사가 함께 성장하도록 돕는 열린 교육 플랫폼입니다.</p>
      <div class="hero-cta">
        <a class="btn btn-primary" href="pages/lessons.html">📚 수업 자료 둘러보기</a>
        <a class="btn btn-secondary" href="pages/teachers.html">🤝 수석교사 만나기</a>
      </div>
    </div>
    <div class="glass hero-card" aria-label="핵심 가치">
      <div class="hero-values">
        <div class="value-tile tone-mint"><span class="en">Teaching</span><strong>수업</strong><p>교실의 배움을 깊게</p></div>
        <div class="value-tile tone-peach"><span class="en">Growth</span><strong>성장</strong><p>동료와 함께 자라는 교사</p></div>
        <div class="value-tile tone-lavender"><span class="en">Network</span><strong>연결</strong><p>전국의 경험을 하나로</p></div>
        <div class="value-tile tone-blue"><span class="en">Future</span><strong>미래</strong><p>AI 시대의 수업 설계</p></div>
      </div>
    </div>
  </div>
</section>

<section class="section-tight" aria-labelledby="h-quick"><div class="container">
  <h2 id="h-quick" class="sr-only">주요 서비스 바로가기</h2>
  <div class="quick-grid">
    <a class="quick-card tone-mint" href="pages/teachers.html"><span class="ico" aria-hidden="true">🔎</span><strong>수석교사 찾기</strong><span class="desc">지역·학교급·교과로 찾기</span></a>
    <a class="quick-card tone-peach" href="pages/lessons.html"><span class="ico" aria-hidden="true">📚</span><strong>수업 자료</strong><span class="desc">지도안·활동지·수업 사례</span></a>
    <a class="quick-card tone-lavender" href="pages/growth.html?category=growth.consulting#archive"><span class="ico" aria-hidden="true">🤝</span><strong>수업 컨설팅</strong><span class="desc">수업 고민을 함께 풀기</span></a>
    <a class="quick-card tone-blue" href="pages/research.html"><span class="ico" aria-hidden="true">🔬</span><strong>교육 연구</strong><span class="desc">보고서·논문·브리핑</span></a>
    <a class="quick-card tone-mint" href="pages/future.html?category=future.lab#archive"><span class="ico" aria-hidden="true">🤖</span><strong>디지털 LAB</strong><span class="desc">AI·디지털 수업 도구</span></a>
    <a class="quick-card tone-peach" href="pages/become.html"><span class="ico" aria-hidden="true">🧭</span><strong>수석교사의 길</strong><span class="desc">자격·선발·연수 안내</span></a>
  </div>
</div></section>

<section class="section" aria-labelledby="h-news"><div class="container">
  <div data-sample-notice hidden style="margin-bottom:18px"></div>
  <div class="split-2">
    <div class="panel"><div class="panel-head"><h2 id="h-news">📰 전국 수석교사 소식</h2><a class="more-link" href="pages/community.html">더 보기</a></div><ul class="mini-list" id="home-news"></ul></div>
    <div class="panel"><div class="panel-head"><h2>🔬 최신 연구 브리핑</h2><a class="more-link" href="pages/research.html?category=research.briefing#archive">더 보기</a></div><ul class="mini-list" id="home-briefing"></ul></div>
  </div>
</div></section>

<section class="section" aria-labelledby="h-lessons"><div class="container">
  <div class="section-head"><div><span class="eyebrow">TEACHING</span><h2 id="h-lessons" class="section-title">📚 최신 수업 자료</h2></div><a class="more-link" href="pages/lessons.html">수업 나눔 전체 보기</a></div>
  <div class="card-grid" id="home-lessons"></div>
</div></section>

<section class="section" aria-labelledby="h-featured"><div class="container">
  <div class="section-head"><div><span class="eyebrow">PICK</span><h2 id="h-featured" class="section-title">⭐ 이달의 추천 콘텐츠</h2></div></div>
  <div class="card-grid" id="home-featured"></div>
</div></section>

<section class="section" aria-labelledby="h-events"><div class="container">
  <div class="split-2">
    <div><div class="section-head"><div><span class="eyebrow">CALENDAR</span><h2 id="h-events" class="section-title">🗓️ 전국 교육 연수 일정</h2></div><a class="more-link" href="pages/community.html?category=community.calendar#archive">전체 일정</a></div>
      <ul class="event-list" id="home-events"></ul></div>
    <div><div class="section-head"><div><span class="eyebrow">STATUS</span><h2 class="section-title">📊 전국 현황</h2></div><a class="more-link" href="pages/about.html#h-status">자세히</a></div>
      <div id="home-stats"></div></div>
  </div>
</div></section>

<section class="section" aria-labelledby="h-join"><div class="container">
  <div class="cta-band">
    <div><span class="eyebrow">JOIN</span><h2 id="h-join">🌱 함께 성장하는 교사 공동체</h2>
    <p>수업 고민이 있는 선생님, 사례를 나누고 싶은 수석교사, 수석교사의 길을 준비하는 선생님 모두를 환영합니다. 자료 제출과 컨설팅 신청은 회원 승인 기능과 함께 차례로 열립니다.</p></div>
    <div class="cta-actions">
      <a class="btn btn-primary" href="pages/growth.html">교사 성장 지원 보기</a>
      <a class="btn btn-secondary" href="pages/become.html">수석교사 되기</a>
    </div>
  </div>
</div></section>`
});

// 8개 섹션
for (const s of TX.SECTIONS) {
  const b = '../';
  pages.push({
    file: 'pages/' + s.page, b, active: s.key, title: s.title, desc: s.desc,
    bodyAttrs: `data-page="section" data-section="${s.key}"`,
    main: pageHero(b, [[s.title]], s.eyebrow, `<span aria-hidden="true">${s.emoji}</span> ${esc(s.title)}`, esc(s.desc)) + '\n' + (INTRO[s.key] ? INTRO[s.key](b) : '') + '\n' + archive(s)
  });
}

// 상세
pages.push({
  file: 'pages/post.html', b: '../', title: '자료 보기', bodyAttrs: 'data-page="post"',
  desc: '수석교사 자료 상세 보기',
  main: `<section class="page-hero" style="padding-bottom:12px"><div class="container"><nav class="breadcrumb" aria-label="현재 위치"><ol id="post-breadcrumb"><li><a href="../index.html">홈</a></li><li aria-current="page">자료 보기</li></ol></nav></div></section>
<section class="section-tight"><div class="container" id="post-root" aria-live="polite"></div></section>`
});

// 검색
pages.push({
  file: 'pages/search.html', b: '../', title: '통합 검색', bodyAttrs: 'data-page="search"',
  desc: '대한민국 수석교사 사이트의 공개 자료를 한 번에 검색합니다.',
  main: pageHero('../', [['통합 검색']], 'SEARCH', '🔎 통합 검색', '제목, 요약, 본문, 태그, 작성자·발행기관에서 공개 자료를 찾습니다.') + `
<section class="section-tight"><div class="container">
  <div data-sample-notice hidden style="margin-bottom:14px"></div>
  <form id="search-form" class="filter-bar" role="search" style="grid-template-columns:minmax(220px,3fr) minmax(0,1fr) minmax(0,1fr) auto">
    <div class="field field-q"><label for="s-q">검색어</label><div class="search-field">${ICON.search}<input class="input" id="s-q" name="q" type="search" placeholder="예: 과정 중심 평가, 질문, 멘토링"></div></div>
    <div class="field"><label for="s-sec">메뉴</label><select class="select" id="s-sec" name="section"><option value="">전체 메뉴</option></select></div>
    <div class="field"><label for="s-sort">정렬</label><select class="select" id="s-sort" name="sort"><option value="latest">최신순</option><option value="oldest">오래된순</option><option value="title">제목순</option></select></div>
    <div class="field"><button class="btn btn-primary" type="submit">검색</button></div>
  </form>
  <div class="list-toolbar"><p id="result-count" class="result-count" aria-live="polite"></p></div>
  <div id="list" class="card-grid"></div>
  <div id="pager"></div>
</div></section>`
});

// 관리자
pages.push({
  file: 'pages/admin.html', b: '../', title: '관리자', bodyAttrs: 'data-page="admin"',
  desc: '대한민국 수석교사 콘텐츠 관리', scripts: ['assets/js/admin.js'],
  main: `<section class="page-hero" style="padding-bottom:16px"><div class="container">
  <span class="eyebrow">ADMIN</span><h1 class="page-title">🔐 관리자</h1>
  <p class="page-desc">승인된 관리자만 이용할 수 있습니다. 권한은 화면이 아니라 서버가 요청마다 확인합니다.</p>
</div></section>
<section class="section-tight"><div class="container" id="admin-root" aria-live="polite"></div></section>`
});

// 정책
pages.push({
  file: 'pages/privacy.html', b: '../', title: '개인정보처리방침', bodyAttrs: 'data-page="static"',
  desc: '대한민국 수석교사 개인정보처리방침',
  main: pageHero('../', [['개인정보처리방침']], 'PRIVACY', '개인정보처리방침', '운영 주체가 확정되면 법률 검토를 거쳐 최종본으로 바꿉니다.') + `
<section class="section-tight"><div class="container"><div class="detail-main prose">
  <div class="notice-bar" role="note"><span aria-hidden="true">📝</span><span><strong>초안</strong>입니다. 운영 주체, 문의처, 보존 기간은 운영자가 확정한 뒤 공개 전에 반드시 바꿔야 합니다.</span></div>
  <h2>1. 수집하는 개인정보</h2>
  <ul><li>회원(관리자 포함): Google 계정의 고유 식별자, 이메일 주소, 표시 이름</li><li>공개 프로필(동의한 경우에만): 지역, 학교급, 교과, 전문 분야, 소개, 사진</li><li>컨설팅 신청(2단계): 신청 내용과 연락에 필요한 정보</li></ul>
  <h2>2. 이용 목적</h2>
  <p>회원 확인과 권한 관리, 자료 제출·심사, 컨설팅 연결, 서비스 운영 기록(감사 로그) 관리에만 씁니다.</p>
  <h2>3. 보존 기간과 파기</h2>
  <p>탈퇴하거나 목적을 달성하면 지체 없이 파기합니다. 법령상 보존이 필요한 경우 그 기간 동안만 보관합니다. 구체적인 보존 기간: <strong>운영자 확정 필요</strong>.</p>
  <h2>4. 공개 범위</h2>
  <p>프로필은 본인이 공개에 동의한 항목만 공개합니다. 상담 내용은 공개하지 않으며 담당자와 권한 있는 관리자만 볼 수 있습니다.</p>
  <h2>5. 처리 위탁 및 저장 위치</h2>
  <p>서비스는 Google Apps Script, Google Sheets, Google Drive를 사용하며 데이터는 비공개 시트와 폴더에 저장됩니다.</p>
  <h2>6. 문의</h2>
  <p>개인정보 보호 책임자 및 문의처: <span data-contact>문의처 확정 전</span></p>
</div></div></section>`
});
pages.push({
  file: 'pages/terms.html', b: '../', title: '이용약관·저작권', bodyAttrs: 'data-page="static"',
  desc: '대한민국 수석교사 이용약관과 저작권 정책',
  main: pageHero('../', [['이용약관·저작권']], 'TERMS', '이용약관·저작권 정책', '운영 주체가 확정되면 법률 검토를 거쳐 최종본으로 바꿉니다.') + `
<section class="section-tight"><div class="container"><div class="detail-main prose">
  <div class="notice-bar" role="note"><span aria-hidden="true">📝</span><span><strong>초안</strong>입니다. 공개 전에 운영자가 확정해야 합니다.</span></div>
  <h2>1. 사이트의 성격</h2>
  <p>이 사이트는 공식 대표기관의 승인 여부가 확인되기 전까지 <strong>독립적인 교육 정보 공유 플랫폼</strong>입니다. 제도·법령 안내는 요약이며, 효력 있는 내용은 법령 원문과 시·도교육청 공고를 따릅니다.</p>
  <h2>2. 이용</h2>
  <p>공개 자료는 누구나 보고 내려받을 수 있습니다. 자료 등록과 관리는 승인된 회원과 관리자만 할 수 있습니다.</p>
  <h2 id="copyright">3. 저작권 정책</h2>
  <ul><li>게시 자료의 저작권은 작성자와 발행기관에 있으며, 자료마다 표시된 <strong>이용 조건</strong>을 따릅니다.</li><li>공식 기관 문서는 원문을 무단 복제하지 않고 원문 링크나 허락된 자료로 안내합니다.</li><li>저작권 침해가 의심되는 자료는 문의처로 알려 주시면 확인 후 비공개 처리합니다.</li></ul>
  <h2 id="oss">4. 오픈소스 고지</h2>
  <p>이 사이트의 일부 화면 요소(토스트 알림 #435, FAQ 아코디언 #424, 페이지 번호 #449, 로그인 폼 #403, 첫 화면 등장 #216·#251)는 <a href="https://github.com/Seokwoooo/lucian-uxui" target="_blank" rel="noopener noreferrer">Lucian UX/UI Prompt</a>를 바탕으로 합니다. MIT License, Copyright (c) 2026 Seokwoooo.</p>
  <p>글꼴: Noto Sans KR (SIL Open Font License 1.1).</p>
</div></div></section>`
});

for (const p of pages) {
  const out = join(ROOT, p.file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, layout(p));
}

// sitemap.xml (공개 목록 페이지. 상세 자료는 API 연결 후 backend 의 sitemap 기능 또는 수동 추가)
const urls = pages.filter((p) => !['pages/admin.html', '404.html', 'pages/post.html'].includes(p.file))
  .map((p) => `  <url><loc>${SITE}/${p.file === 'index.html' ? '' : p.file}</loc></url>`).join('\n');
writeFileSync(join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
// 404.html: GitHub Pages가 어떤 경로에서든 보여 주므로 외부 파일에 기대지 않는 독립 페이지로 만듭니다.
writeFileSync(join(ROOT, '404.html'), `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>페이지를 찾을 수 없습니다 | 대한민국 수석교사</title><meta name="robots" content="noindex">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:"Noto Sans KR","Apple SD Gothic Neo",system-ui,sans-serif;background:#F8FAF7;color:#1F3446;word-break:keep-all}
main{max-width:420px;padding:32px 24px;text-align:center}h1{font-size:24px;margin:12px 0}p{color:#4A5F6E;line-height:1.7}
a{display:inline-block;margin:8px 4px;padding:10px 20px;border-radius:999px;background:#254C67;color:#fff;font-weight:600;text-decoration:none}
a.sub{background:#fff;color:#254C67;border:1px solid rgba(37,76,103,.2)}a:focus-visible{outline:3px solid #3E8A8A;outline-offset:2px}</style></head>
<body><main><div style="font-size:40px" aria-hidden="true">🧭</div><h1>페이지를 찾을 수 없습니다</h1><p>주소가 바뀌었거나 삭제된 페이지일 수 있습니다.</p>
<a href="/" data-home>홈으로</a><a class="sub" href="/pages/search.html" data-search>검색하기</a></main>
<script>(function(){var b='/';if(/\\.github\\.io$/.test(location.hostname)){var s=location.pathname.split('/')[1];if(s)b='/'+s+'/';}
document.querySelector('[data-home]').href=b;document.querySelector('[data-search]').href=b+'pages/search.html';})();</script></body></html>
`);
console.log('생성 완료:', pages.map((p) => p.file).join(', '));

// backend/Taxonomy.gs — 프론트엔드와 같은 분류 체계를 GAS에 복사
const tax = { SECTIONS: TX.SECTIONS, REGIONS: TX.REGIONS, SCHOOL_LEVELS: TX.SCHOOL_LEVELS, SUBJECTS: TX.SUBJECTS };
writeFileSync(join(ROOT, 'backend/Taxonomy.gs'), `/**
 * 분류 체계 (Taxonomy.gs) — 자동 생성 파일입니다. 직접 고치지 마세요.
 * 원본: assets/js/taxonomy.js → node tools/build-pages.mjs 실행 시 다시 만들어집니다.
 */
var TAXONOMY = ${JSON.stringify(tax, null, 1)};

function categoryById_(id) {
  for (var i = 0; i < TAXONOMY.SECTIONS.length; i++) {
    var cats = TAXONOMY.SECTIONS[i].cats;
    for (var j = 0; j < cats.length; j++) if (cats[j].id === id) return cats[j];
  }
  return null;
}
`);
console.log('backend/Taxonomy.gs 생성');
