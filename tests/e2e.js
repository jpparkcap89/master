// 브라우저 E2E 점검: node tests/e2e.js
// - 정적 사이트를 8080, 모의 GAS API(backend/*.gs 실행)를 8090 포트에서 띄우고 Playwright로 실제 클릭을 검사합니다.
// - Google 로그인 스크립트는 테스트용 가짜 객체로 바꿉니다(실제 Google 로그인은 배포 후 직접 확인 필요).
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const { chromium } = require('playwright');
const { createContext } = require('./gas-mock');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.xml': 'application/xml' };
const future = Math.floor(Date.now() / 1000) + 3600;
const gas = createContext({ tokens: { 'tok-admin': { aud: 'test-client', iss: 'accounts.google.com', exp: String(future), email_verified: 'true', sub: 'a1', email: 'admin@example.com', name: '관리자' } } });
gas.run('setup()');

const results = [];
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); console.log('PASS', name); }
  catch (e) { results.push(['FAIL', name, e.message]); console.log('FAIL', name, '\n   ', e.message.split('\n')[0]); }
}

function staticServer() {
  return http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      res.writeHead(404, { 'Content-Type': TYPES['.html'] }); return res.end(fs.readFileSync(path.join(ROOT, '404.html')));
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    res.end(fs.readFileSync(f));
  }).listen(8080);
}
function apiServer() {
  return http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const send = (obj) => { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(obj)); };
    if (req.method === 'GET') return send(gas.get(Object.fromEntries(u.searchParams)));
    let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => send(gas.post(JSON.parse(body))));
  }).listen(8090);
}

(async () => {
  const s1 = staticServer(), s2 = apiServer();
  const browser = await chromium.launch();
  const B = 'http://localhost:8080/';
  const errors = [];
  async function page(opts = {}, live = false) {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|fonts\.g/.test(m.text())) errors.push(m.text()); });
    await p.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    if (live) {
      await p.route('**/assets/js/config.js*', async (r) => {
        const body = fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8')
          .replace(/API_URL: '[^']*'/, "API_URL: 'http://localhost:8090/exec'").replace("GOOGLE_CLIENT_ID: ''", "GOOGLE_CLIENT_ID: 'test-client'");
        r.fulfill({ status: 200, contentType: 'text/javascript', body });
      });
      await p.route('**/accounts.google.com/gsi/client', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: `
        window.google = { accounts: { id: {
          initialize(o) { this.cb = o.callback; },
          renderButton(el) { const b = document.createElement('button'); b.type='button'; b.textContent = 'Google로 로그인(테스트)'; b.id='fake-gsi'; b.onclick = () => this.cb({ credential: 'tok-admin' }); el.appendChild(b); },
          disableAutoSelect() {}
        } } };` }));
    } else {
      await p.route('**/assets/js/config.js*', async (r) => {
        const body = fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8').replace(/API_URL: '[^']*'/, "API_URL: ''").replace('PAGE_SIZE: 12', 'PAGE_SIZE: 3');
        r.fulfill({ status: 200, contentType: 'text/javascript', body });
      });
    }
    return p;
  }

  /* ---------- 예시 데이터 모드 ---------- */
  const p = await page({ viewport: { width: 1280, height: 900 } });
  await step('메인: 예시 안내, 소식·카드·일정 표시, 통계는 숫자 없이 준비 중', async () => {
    await p.goto(B + 'index.html'); await p.waitForSelector('#home-lessons .post-card');
    assert.ok(await p.isVisible('[data-sample-notice] .notice-bar'));
    assert.equal(await p.locator('#home-lessons .post-card').count(), 3);
    assert.ok((await p.locator('#home-news li').count()) >= 1);
    assert.ok((await p.locator('#home-events .event-item').count()) >= 1);
    assert.match(await p.textContent('#home-stats'), /확인된 현황 자료를 준비/);
  });
  await step('섹션: 분류 탭(키보드), 필터, URL 공유, 빈 결과·초기화', async () => {
    await p.goto(B + 'pages/lessons.html'); await p.waitForSelector('#list .post-card');
    assert.match(await p.textContent('#result-count'), /총 7건/);
    await p.focus('#cat-tabs [data-cat=""]'); await p.keyboard.press('ArrowRight');
    await p.waitForFunction(() => location.search.includes('category=lessons.inquiry'));
    await p.waitForFunction(() => /총 2건/.test(document.querySelector('#result-count').textContent));
    await p.selectOption('#f-region', '부산');
    await p.waitForSelector('#list .state-box');
    await p.click('[data-reset]');
    await p.waitForFunction(() => /총 7건/.test(document.querySelector('#result-count').textContent));
    await p.goto(B + 'pages/lessons.html?schoolLevel=' + encodeURIComponent('고등학교') + '#archive');
    await p.waitForFunction(() => /총 2건/.test(document.querySelector('#result-count').textContent));
    assert.equal(await p.inputValue('#f-level'), '고등학교');
  });
  await step('페이지 번호(Lucian #449): 다음 페이지 이동과 URL 반영', async () => {
    await p.goto(B + 'pages/lessons.html'); await p.waitForSelector('.u449-nav');
    assert.equal(await p.locator('.u449-n').count(), 3);
    await p.click('.u449-nx');
    await p.waitForFunction(() => location.search.includes('page=2'));
    assert.equal(await p.getAttribute('.u449-n[aria-current]', 'aria-label'), '2페이지');
  });
  await step('상세: 안전한 본문 렌더링, 자료 정보, 주소 복사 토스트(Lucian #435)', async () => {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await p.goto(B + 'pages/post.html?id=sample-024'); await p.waitForSelector('.detail-main h1');
    assert.match(await p.title(), /관련 법령 원문 안내/);
    assert.ok(await p.isVisible('.prose h2'));
    assert.match(await p.textContent('.detail-side'), /국가법령정보센터/);
    await p.click('[data-share]'); await p.waitForSelector('.u435-t');
    assert.match(await p.textContent('.u435-t'), /주소를 복사했습니다/);
    await p.goto(B + 'pages/post.html?id=does-not-exist'); await p.waitForSelector('.state-box');
    assert.match(await p.textContent('.state-box'), /찾을 수 없습니다/);
  });
  await step('마크다운 정제: 스크립트·javascript: 링크 차단', async () => {
    const html = await p.evaluate(() => MT.util.markdown('<img src=x onerror=alert(1)>\n[클릭](javascript:alert(1)) [정상](https://moe.go.kr)\n<script>alert(1)</script>'));
    assert.ok(!/<img|<script|href="javascript/i.test(html), html);
    assert.ok(html.includes('href="https://moe.go.kr"'));
  });
  await step('통합 검색', async () => {
    await p.goto(B + 'pages/search.html?q=' + encodeURIComponent('브리핑')); await p.waitForSelector('#list .post-card');
    assert.match(await p.textContent('#result-count'), /검색 결과 2건/);
    await p.fill('#s-q', '없는낱말zz'); await p.press('#s-q', 'Enter');
    await p.waitForSelector('#list .state-box');
  });
  await step('FAQ(Lucian #424): 펼치기와 방향키 이동', async () => {
    await p.goto(B + 'pages/about.html'); await p.waitForSelector('.u424-q');
    const q = p.locator('.u424-q').first();
    await q.click(); assert.equal(await q.getAttribute('aria-expanded'), 'true');
    await q.press('ArrowDown');
    assert.equal(await p.evaluate(() => document.activeElement === document.querySelectorAll('.u424-q')[1]), true);
  });

  const m = await page({ viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true });
  await step('모바일 375px: 메뉴 열기·하위 메뉴·Esc 닫기, 가로 넘침 없음', async () => {
    await m.goto(B + 'index.html'); await m.waitForSelector('#home-lessons .post-card');
    assert.equal(await m.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await m.click('.menu-toggle'); assert.ok(await m.isVisible('#mobile-nav'));
    await m.click('[aria-controls="m-lessons"]'); assert.ok(await m.isVisible('#m-lessons'));
    await m.keyboard.press('Escape'); assert.ok(await m.isHidden('#mobile-nav'));
    assert.equal(await m.evaluate(() => document.activeElement.classList.contains('menu-toggle')), true);
  });

  /* ---------- API 연동 모드 (모의 GAS) ---------- */
  const a = await page({ viewport: { width: 1280, height: 900 } }, true);
  await step('API 모드: 빈 데이터일 때 준비 중 화면(가짜 실적 없음)', async () => {
    await a.goto(B + 'pages/research.html'); await a.waitForSelector('#list .state-box');
    assert.match(await a.textContent('#list'), /준비 중입니다/);
    assert.ok(await a.isHidden('[data-sample-notice]'));
  });
  await step('관리자: 로그인 → 대시보드 → 콘텐츠 등록·게시 → 공개 화면 반영', async () => {
    await a.goto(B + 'pages/admin.html'); await a.click('#fake-gsi');
    await a.waitForSelector('.stat-grid');
    await a.click('[data-tab="posts"]'); await a.click('[data-new]');
    await a.waitForSelector('#pf-title');
    assert.equal(await a.evaluate(() => document.activeElement.id), 'pf-title', '모달 첫 입력에 초점');
    await a.fill('#pf-title', '과정 중심 평가 연수 자료');
    await a.selectOption('#pf-cat', 'research.reports');
    await a.fill('#pf-sum', '연수 자료 요약');
    await a.fill('#pf-body', '## 개요\n- 항목 하나\n**중요**');
    await a.fill('#pf-url', 'not-a-url');
    await a.click('.modal-foot .btn-primary');
    assert.match(await a.textContent('[data-err]'), /http/);
    await a.fill('#pf-url', 'https://www.kice.re.kr');
    await a.fill('#pf-year', '2026');
    await a.click('.modal-foot .btn-primary');
    await a.waitForSelector('.modal-backdrop', { state: 'detached' });
    await a.waitForSelector('#a-list tbody tr');
    assert.match(await a.textContent('#a-list'), /과정 중심 평가 연수 자료/);
    await a.goto(B + 'pages/research.html'); await a.waitForSelector('#list .post-card');
    assert.match(await a.textContent('#list'), /과정 중심 평가 연수 자료/);
    await a.click('#list .post-card h3 a'); await a.waitForSelector('.detail-main h1');
    assert.match(await a.textContent('.detail-side'), /2026/);
  });
  await step('관리자: 모달 Esc 닫기·초점 복원, 미저장 내용 확인(브라우저 confirm 미사용)', async () => {
    await a.goto(B + 'pages/admin.html'); await a.click('#fake-gsi'); await a.waitForSelector('.stat-grid');
    await a.click('[data-tab="events"]'); await a.waitForSelector('[data-new]');
    await a.click('[data-new]'); await a.waitForSelector('#ev-t');
    await a.keyboard.press('Escape');
    await a.waitForSelector('.modal-backdrop', { state: 'detached' });
    assert.equal(await a.evaluate(() => document.activeElement.hasAttribute('data-new')), true, '초점 복원');
    await a.click('[data-tab="posts"]'); await a.click('[data-new]'); await a.fill('#pf-title', '쓰다 만 글');
    let dialog = false; a.once('dialog', (d) => { dialog = true; d.dismiss(); });
    await a.keyboard.press('Escape');
    await a.waitForSelector('text=저장하지 않은 내용이 있습니다');
    assert.equal(dialog, false);
    await a.click('.modal-backdrop >> nth=1 >> .btn-danger');
    await a.waitForSelector('.modal-backdrop', { state: 'detached' });
  });
  await step('관리자: 일정 등록 → 공개 일정 반영, 설정 → 사이트 이름 동기화', async () => {
    await a.click('[data-tab="events"]'); await a.click('[data-new]');
    await a.fill('#ev-t', '수석교사 수업 나눔 축제'); await a.fill('#ev-s', '2099-03-02');
    await a.click('.modal-foot .btn-primary'); await a.waitForSelector('text=수석교사 수업 나눔 축제');
    await a.click('[data-tab="settings"]'); await a.fill('#s-name', '대한민국 수석교사 플랫폼');
    await a.click('#admin-panel [type=submit]'); await a.waitForSelector('text=설정을 저장했습니다');
    await a.goto(B + 'pages/community.html'); await a.waitForSelector('#events-list .event-item');
    assert.match(await a.textContent('#events-list'), /수석교사 수업 나눔 축제/);
    await a.waitForFunction(() => document.title.endsWith('대한민국 수석교사 플랫폼'));
  });

  await step('콘솔 오류 없음', async () => { assert.deepEqual(errors, []); });

  await browser.close(); s1.close(); s2.close();
  const fail = results.filter((r) => r[0] === 'FAIL').length;
  console.log(`\n결과: ${results.length - fail}/${results.length} 통과`);
  process.exit(fail ? 1 : 0);
})();
