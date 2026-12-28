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
const gas = createContext({ tokens: { 'tok-admin': { aud: 'test-client', iss: 'accounts.google.com', exp: String(future), email_verified: 'true', sub: 'a1', email: 'admin@example.com', name: '관리자' }, 'tok-teacher': { aud: 'test-client', iss: 'accounts.google.com', exp: String(future), email_verified: 'true', sub: 't1', email: 'teacher@school.kr', name: '김수석' } } });
gas.run('setup()');

const results = [];
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); console.log('PASS', name); }
  catch (e) { results.push(['FAIL', name, e.message]); console.log('FAIL', name, e.message); }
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
          renderButton(el) { const b = document.createElement('button'); b.type='button'; b.textContent = 'Google로 로그인(테스트)'; b.id='fake-gsi'; b.onclick = () => this.cb({ credential: window.__cred || 'tok-admin' }); el.appendChild(b); },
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
  await step('메인: 예시 안내, 자료가 있는 칸과 메뉴만 표시', async () => {
    await p.goto(B + 'index.html'); await p.waitForSelector('#home-lessons .post-card');
    assert.ok(await p.isVisible('[data-sample-notice] .notice-bar'));
    assert.equal(await p.locator('#home-lessons .post-card').count(), 3);
    assert.ok((await p.locator('#home-news li').count()) >= 1);
    assert.ok((await p.locator('#home-events .event-item').count()) >= 1);
    await p.waitForSelector('.gnb [data-optional="community"]', { state: 'visible' });
    assert.equal(await p.locator('.gnb-sub').count(), 0);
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
  await step('모바일 375px: 메뉴 열기·Esc 닫기, 가로 넘침 없음', async () => {
    await m.goto(B + 'index.html'); await m.waitForSelector('#home-lessons .post-card');
    assert.equal(await m.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await m.click('.menu-toggle'); assert.ok(await m.isVisible('#mobile-nav'));
    await m.keyboard.press('Escape'); assert.ok(await m.isHidden('#mobile-nav'));
    assert.equal(await m.evaluate(() => document.activeElement.classList.contains('menu-toggle')), true);
  });

  /* ---------- API 연동 모드 (모의 GAS) ---------- */
  const a = await page({ viewport: { width: 1280, height: 900 } }, true);
  await step('API 모드: 빈 데이터일 때 준비 중 화면(가짜 실적 없음)', async () => {
    await a.goto(B + 'index.html'); await a.waitForTimeout(500);
    assert.equal(await a.locator('.state-box:visible').count(), 0, '첫 화면에 빈 안내 칸이 없음');
    assert.deepEqual(await a.locator('.gnb-link:visible').allTextContents(), ['수석교사 소개', '수업 나눔', '교사 성장 지원', '연수 일정', '수석교사 되기']);
    await a.goto(B + 'pages/research.html'); await a.waitForSelector('#list .state-box');
    assert.match(await a.textContent('#list'), /아직 올라온 자료가 없습니다/);
    assert.ok(await a.isHidden('#filter-form'));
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
    await a.goto(B + 'pages/events.html'); await a.waitForSelector('#events-list .event-item');
    assert.match(await a.textContent('#events-list'), /수석교사 수업 나눔 축제/);
    await a.waitForFunction(() => document.title.endsWith('대한민국 수석교사 플랫폼'));
  });

  const t = await page({ viewport: { width: 1280, height: 900 }, acceptDownloads: true }, true);
  await t.addInitScript(() => { window.__cred = 'tok-teacher'; });
  const api = (tok, action, payload) => gas.post({ action, idToken: tok, requestId: 'e2e-' + Math.random().toString(36).slice(2) + '-xxxx', payload });
  let memberPost;
  await step('회원 전용 글: 비회원에게는 제목·요약만', async () => {
    const f = api('tok-admin', 'uploadFile', { name: '지도안.pdf', mimeType: 'application/pdf', base64: Buffer.from('PDF!').toString('base64'), visibility: 'members' }).data;
    memberPost = api('tok-admin', 'submitPost', { title: '회원에게만 나누는 지도안', categoryId: 'lessons.materials', summary: '요약은 누구나', body: '## 회원 본문', visibility: 'members', status: 'published', attachmentIds: [f.id], resource: {} }).data.id;
    await t.goto(B + 'pages/post.html?id=' + memberPost); await t.waitForSelector('.lock-box');
    const txt = await t.textContent('#post-root');
    assert.match(txt, /요약은 누구나/); assert.ok(!/회원 본문|지도안\.pdf/.test(txt));
  });
  await step('회원가입: Google 확인 → 필수 항목·동의 확인 → 신청 → 승인 대기', async () => {
    await t.goto(B + 'pages/join.html'); await t.click('#fake-gsi');
    await t.waitForSelector('#mb-name'); assert.equal(await t.inputValue('#mb-name'), '김수석');
    await t.click('.member-card [type=submit]'); assert.match(await t.textContent('[data-err]'), /직위/);
    await t.selectOption('#mb-pos', '수석교사'); await t.fill('#mb-school', '한빛초등학교'); await t.selectOption('#mb-region', '경기'); await t.selectOption('#mb-level', '초등학교');
    assert.equal((await t.locator('#mb-subject option').allTextContents())[1], '초등'); await t.selectOption('#mb-subject', '초등');
    await t.click('.member-card [type=submit]'); assert.match(await t.textContent('[data-err]'), /동의/);
    if (process.env.SHOT) await t.screenshot({ path: process.env.SHOT + '/join.png', fullPage: true });
    await t.check('[name=consent]'); await t.click('.member-card [type=submit]');
    await t.waitForSelector('text=가입 신청을 받았습니다');
    assert.equal(await t.textContent('[data-account]'), '내 정보');
    if (process.env.SHOT) await t.screenshot({ path: process.env.SHOT + '/pending.png' });
    await t.goto(B + 'pages/post.html?id=' + memberPost); await t.waitForSelector('.lock-box');
    assert.match(await t.textContent('.lock-box'), /승인을 기다리고/);
    if (process.env.SHOT) await t.screenshot({ path: process.env.SHOT + '/lock.png' });
  });
  await step('관리자 승인 → 회원이 본문 열람·첨부 내려받기', async () => {
    await a.goto(B + 'pages/admin.html'); await a.click('#fake-gsi'); await a.waitForSelector('.stat-grid');
    await a.click('[data-tab="users"]'); await a.waitForSelector('[data-ok]');
    if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT + '/users.png' });
    await a.click('[data-ok]'); await a.waitForSelector('[data-ok]', { state: 'detached' });
    await t.goto(B + 'pages/post.html?id=' + memberPost); await t.waitForSelector('.prose h2');
    assert.match(await t.textContent('.prose'), /회원 본문/);
    const [d] = await Promise.all([t.waitForEvent('download'), t.click('[data-file]')]);
    assert.equal(d.suggestedFilename(), '지도안.pdf');
    assert.equal(fs.readFileSync(await d.path(), 'utf8'), 'PDF!');
  });
  await step('회원 로그아웃 → 다시 로그인하면 보던 글로, 탈퇴하면 정보 삭제', async () => {
    await t.goto(B + 'pages/member.html'); await t.click('[data-logout]'); await t.waitForSelector('#fake-gsi');
    await t.goto(B + 'pages/post.html?id=' + memberPost); await t.click('.lock-box .btn-primary');
    await t.click('#fake-gsi'); await t.waitForURL(/post\.html/); await t.waitForSelector('.prose h2');
    await t.goto(B + 'pages/member.html'); await t.click('[data-withdraw]'); await t.click('.modal-foot .btn-danger');
    await t.waitForSelector('#fake-gsi');
    assert.equal(JSON.stringify(gas.sheets.Users.data).includes('teacher@school.kr'), false);
  });
  await step('문구 편집: 관리자에게만 연필, 저장하면 방문자 화면에 반영, FAQ·원래대로', async () => {
    await t.goto(B + 'index.html'); assert.equal(await t.locator('.pencil').count(), 0, '비관리자');
    const tok = gas.sheets.Settings.data.push(['adminPassword', 'pw', '']) && api('', 'adminLogin', { password: 'pw' }).data.token;
    await a.evaluate((k) => sessionStorage.setItem('mt_admin_session', k), tok);
    await a.goto(B + 'index.html'); await a.waitForSelector('.pencil');
    assert.equal(await a.textContent('[data-account]'), '관리자');
    if (process.env.SHOT) { await a.waitForTimeout(2500); await a.screenshot({ path: process.env.SHOT + '/pencil.png' }); }
    await a.click('.hero .pencil');
    const lead = a.locator('.text-form textarea').first();
    assert.match(await lead.inputValue(), /\*\*수업과 연구/);
    if (process.env.SHOT) { await a.waitForTimeout(600); await a.screenshot({ path: process.env.SHOT + '/pencil2.png' }); }
    await lead.fill('새 소개 글 **강조** <img src=x onerror=alert(1)>');
    await a.click('.modal-foot .btn-primary'); await a.waitForSelector('.modal-backdrop', { state: 'detached' });
    assert.equal(await a.innerHTML('.hero-lead'), '새 소개 글 <strong>강조</strong> &lt;img src=x onerror=alert(1)&gt;');
    await t.goto(B + 'index.html'); await t.waitForFunction(() => /새 소개 글/.test(document.querySelector('.hero-lead').textContent));
    await a.goto(B + 'pages/about.html'); await a.click('section:has([data-faq]) .pencil');
    await a.locator('.text-form .field:has(label:text("질문")) input').first().fill('바뀐 질문?');
    await a.click('.modal-foot .btn-primary'); await a.waitForSelector('.u424-q:has-text("바뀐 질문?")');
    await a.goto(B + 'index.html'); await a.click('.hero .pencil'); await a.click('[data-reset]:visible'); await a.click('.modal-foot .btn-primary');
    await a.waitForFunction(() => /수석교사 제도를 바르게/.test(document.querySelector('.hero-lead').textContent));
    const pid = api('tok-admin', 'adminListPosts', {}).data.items[0].id;
    await a.goto(B + 'pages/admin.html?edit=' + pid); await a.waitForSelector('#pf-title');
  });
  await step('연수 일정: 관리자가 페이지에서 바로 등록하면 방문자에게 보임', async () => {
    await t.goto(B + 'pages/events.html'); await t.waitForSelector('#events-list li'); assert.ok(await t.isHidden('#events-admin'));
    await a.goto(B + 'pages/events.html'); await a.click('#events-admin .btn-primary');
    await a.waitForSelector('#ev-t'); await a.fill('#ev-t', '수석교사 겨울 연수'); await a.fill('#ev-s', '2099-01-15'); await a.fill('#ev-o', '수석교사회');
    await a.click('.modal-foot .btn-primary'); await a.waitForSelector('.modal-backdrop', { state: 'detached' });
    await a.waitForSelector('#admin-panel td:has-text("수석교사 겨울 연수")');
    await t.goto(B + 'pages/events.html'); await t.waitForSelector('.event-item:has-text("수석교사 겨울 연수")');
    if (process.env.SHOT) { await a.goto(B + 'pages/events.html'); await a.waitForSelector('.event-item'); await a.waitForTimeout(700); await a.screenshot({ path: process.env.SHOT + '/events.png' }); }
  });
  await step('콘솔 오류 없음', async () => { assert.deepEqual(errors, []); });

  await browser.close(); s1.close(); s2.close();
  const fail = results.filter((r) => r[0] === 'FAIL').length;
  console.log(`\n결과: ${results.length - fail}/${results.length} 통과`);
  process.exit(fail ? 1 : 0);
})();
