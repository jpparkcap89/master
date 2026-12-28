/* =========================================================
   관리자 화면 (admin.js)
   - 관리자 비밀번호(Settings 시트 adminPassword)로 로그인해 받은 세션 토큰을 POST 본문에 담아 보냅니다.
   - config.js 에 GOOGLE_CLIENT_ID 가 있으면 Google 로그인 버튼도 함께 보여 줍니다.
   - 화면에서 메뉴를 숨기는 것은 편의일 뿐이며, 모든 권한은 GAS 서버가 요청마다 다시 확인합니다.
   - 세션 토큰은 탭 단위 sessionStorage 에만 둡니다(탭을 닫으면 사라짐). Google ID 토큰은 저장하지 않습니다.
   ========================================================= */
(function () {
  'use strict';
  var CFG = window.MT_CONFIG, TX = window.MT_TAXONOMY, MT = window.MT, U = MT.util;
  var root, idToken = '', me = null, current = 'dashboard';
  var ROLE_LABEL = { member: '승인 회원', editor: '편집 관리자', super_admin: '총괄 관리자' };
  var USER_STATUS = { pending: '승인 대기', active: '활성', suspended: '정지' };

  function call(action, payload, requestId) {
    return MT.api.post(action, payload, idToken, requestId).catch(function (e) {
      if (e.code === 'UNAUTHENTICATED') { idToken = ''; me = null; saveSession(''); MT.toast('로그인이 만료되었습니다. 다시 로그인해 주세요.', { type: 'error' }); renderLogin(); }
      throw e;
    });
  }
  function isEditor() { return me && (me.role === 'editor' || me.role === 'super_admin') && me.status === 'active'; }
  function isSuper() { return me && me.role === 'super_admin' && me.status === 'active'; }

  /* ---------- 로그인 ---------- */
  // 비밀번호 로그인(기본): 서버가 Settings 시트의 adminPassword 와 비교해 세션 토큰을 줍니다.
  // 세션 토큰은 이 탭의 sessionStorage 에만 두어 새로고침해도 유지되고, 탭을 닫으면 사라집니다.
  var SKEY = 'mt_admin_session';
  function saveSession(t) { try { if (t) sessionStorage.setItem(SKEY, t); else sessionStorage.removeItem(SKEY); } catch (e) { /* 저장소 사용 불가 */ } MT.refreshAccount(); }
  function loadSession() { try { return sessionStorage.getItem(SKEY) || ''; } catch (e) { return ''; } }

  function renderLogin(msg) {
    if (!MT.api.isLive()) {
      root.innerHTML = '<div class="state-box"><span class="ico" aria-hidden="true">🔌</span><strong>운영 API가 연결되지 않았습니다</strong><p>assets/js/config.js 의 API_URL 에 GAS 웹앱 /exec 주소를 넣어야 관리 기능을 쓸 수 있습니다. 자세한 방법은 docs/설치_배포_가이드.md 를 보세요.</p></div>';
      return;
    }
    root.innerHTML = (msg ? '<div class="notice-bar" role="alert" style="max-width:340px;margin:0 auto 14px">' + U.esc(msg) + '</div>' : '') +
      '<div id="login-card"></div>' +
      (CFG.GOOGLE_CLIENT_ID ? '<p class="section-desc" style="text-align:center;margin:18px 0 10px">또는</p><div id="gsi-btn" style="display:flex;justify-content:center;min-height:44px"></div>' : '');
    // Lucian #403 이식: 버튼이 차오르는 동안 비밀번호 확인과 대시보드 자료 준비를 이어서 끝내고, 완성된 화면을 한 번에 엽니다.
    MT.login(document.getElementById('login-card'), function (pw) {
      return MT.api.post('adminLogin', { password: pw }, '').then(function (r) {
        return preload(r.token).then(function (d) {
          return function () { idToken = r.token; saveSession(r.token); me = r.user; renderShell(d); };
        });
      });
    });
    if (CFG.GOOGLE_CLIENT_ID) {
      MT.loadGsi().then(function () {
        google.accounts.id.initialize({ client_id: CFG.GOOGLE_CLIENT_ID, callback: onCredential, auto_select: false, ux_mode: 'popup' });
        google.accounts.id.renderButton(document.getElementById('gsi-btn'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'ko', shape: 'pill' });
      }).catch(function () {
        document.getElementById('gsi-btn').innerHTML = '<p class="field-error">Google 로그인 스크립트를 불러오지 못했습니다.</p>';
      });
    }
  }
  // 대시보드 자료를 미리 받아 둡니다. 실패하면 null 을 넘겨 대시보드가 직접 다시 불러오게(오류 안내·다시 시도) 합니다.
  function preload(token) { return MT.api.post('adminDashboard', {}, token).catch(function () { return null; }); }
  function resumeSession() {
    var t = loadSession();
    if (!t || !MT.api.isLive()) { renderLogin(); return; }
    idToken = t;
    var bar = MT.fillBar(root, '관리 화면을 여는 중');
    Promise.all([MT.api.post('me', {}, t), preload(t)]).then(function (r) {
      bar.done(function () { me = r[0]; renderShell(r[1]); });
    }, function () { idToken = ''; saveSession(''); renderLogin(); });
  }
  function onCredential(resp) {
    idToken = resp.credential;
    var bar = MT.fillBar(root, '계정을 확인하는 중');
    call('me', {}).then(function (u) {
      me = u;
      if (!isEditor()) {
        root.innerHTML = '<div class="state-box"><span class="ico" aria-hidden="true">🙏</span><strong>' + (u.status === 'pending' ? '승인을 기다리고 있습니다' : '관리 권한이 없습니다') + '</strong>' +
          '<p>' + U.esc(u.email) + ' 계정은 현재 ' + U.esc(ROLE_LABEL[u.role] || u.role) + ' · ' + U.esc(USER_STATUS[u.status] || u.status) + ' 상태입니다. 관리 기능은 편집 관리자 이상만 쓸 수 있습니다.</p>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-logout>로그아웃</button></div>';
        root.querySelector('[data-logout]').addEventListener('click', logout);
        return;
      }
      return preload(idToken).then(function (d) { bar.done(function () { renderShell(d); }); });
    }).catch(function (e) { idToken = ''; renderLogin(e.message); });
  }
  function logout() {
    if (idToken.indexOf('sess.') === 0) MT.api.post('logout', {}, idToken).catch(function () {});
    idToken = ''; me = null; saveSession('');
    if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
    renderLogin();
  }

  /* ---------- 틀 ---------- */
  var TABS = [
    ['dashboard', '대시보드', false], ['pages', '페이지 문구', false], ['posts', '콘텐츠', false], ['events', '연수 일정', false], ['stats', '현황 통계', false],
    ['users', '회원', true], ['settings', '설정', true], ['logs', '감사 로그', true]
  ];
  function renderShell(pre) {
    if (pre) current = 'dashboard';
    var tabs = TABS.filter(function (t) { return !t[2] || isSuper(); });
    root.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px">' +
      '<p class="result-count"><strong>' + U.esc(me.displayName || me.email) + '</strong> · ' + U.esc(ROLE_LABEL[me.role]) + '</p>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-logout>로그아웃</button></div>' +
      '<div class="admin-shell"><div class="admin-nav" role="tablist" aria-label="관리 메뉴" aria-orientation="vertical">' +
      tabs.map(function (t) { return '<button type="button" role="tab" id="tab-' + t[0] + '" aria-controls="admin-panel" data-tab="' + t[0] + '" aria-selected="' + (t[0] === current) + '">' + t[1] + '</button>'; }).join('') +
      '</div><div id="admin-panel" role="tabpanel" tabindex="-1"></div></div>';
    root.querySelector('[data-logout]').addEventListener('click', logout);
    root.querySelectorAll('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () {
        current = b.getAttribute('data-tab');
        root.querySelectorAll('[data-tab]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
        show();
      });
    });
    show(pre);
    // 글 화면의 '이 글 고치기'로 들어온 경우 편집 창을 바로 엽니다.
    var q = U.params(), tab = q.tab && root.querySelector('[data-tab="' + q.tab.replace(/[^a-z]/g, '') + '"]');
    if (q.edit || tab) history.replaceState(null, '', location.pathname);
    if (tab) tab.click();
    if (tab && q.tab === 'events' && q.new) editEvent({});
    if (q.edit) editPost(q.edit);
  }
  function panel() { return document.getElementById('admin-panel'); }
  function show(pre) {
    var p = panel();
    p.setAttribute('aria-labelledby', 'tab-' + current);
    MT.fillBar(p, '불러오는 중');
    ({ dashboard: dashboard, pages: pagesTab, posts: posts, events: eventsTab, stats: statsTab, users: users, settings: settings, logs: logs }[current] || dashboard)(p, pre);
  }
  function fail(p, e, retry) { U.error(p, e, retry); }

  /* ---------- 대시보드 ---------- */
  function dashboard(p, pre) {
    (pre ? Promise.resolve(pre) : call('adminDashboard', {})).then(function (d) {
      var tile = function (k, v, tone) { return '<div class="stat-tile tone-' + tone + '"><span class="v">' + U.esc(v) + '</span><span class="k">' + k + '</span></div>'; };
      p.innerHTML = '<h2 class="section-title" style="margin-bottom:14px">대시보드</h2><div class="stat-grid">' +
        tile('심사 대기', d.pending, 'peach') + tile('게시 중', d.published, 'mint') + tile('임시저장', d.draft, 'blue') + tile('승인 대기 회원', d.pendingUsers, 'lavender') +
        '</div><div class="split-2" style="margin-top:20px"><div class="panel"><div class="panel-head"><h3>최근 수정 콘텐츠</h3></div><ul class="mini-list">' +
        (d.recent.length ? d.recent.map(function (x) { return '<li><a href="#" data-edit="' + U.esc(x.id) + '"><span class="t">' + U.esc(x.title) + '</span><span class="d">' + U.esc(TX.STATUSES[x.status] || x.status) + '</span></a></li>'; }).join('') : '<li><p style="padding:12px 0">아직 콘텐츠가 없습니다.</p></li>') +
        '</ul></div><div class="panel"><div class="panel-head"><h3>바로 하기</h3></div><div style="display:flex;flex-wrap:wrap;gap:8px">' +
        '<button type="button" class="btn btn-primary btn-sm" data-new>새 콘텐츠 등록</button><button type="button" class="btn btn-secondary btn-sm" data-go="events">일정 관리</button>' +
        (isSuper() ? '<button type="button" class="btn btn-secondary btn-sm" data-go="users">회원 승인</button>' : '') + '</div></div></div>';
      p.querySelector('[data-new]').addEventListener('click', function () { editPost(null); });
      p.querySelectorAll('[data-go]').forEach(function (b) { b.addEventListener('click', function () { root.querySelector('[data-tab="' + b.getAttribute('data-go') + '"]').click(); }); });
      p.querySelectorAll('[data-edit]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); editPost(a.getAttribute('data-edit')); }); });
    }).catch(function (e) { fail(p, e, function () { dashboard(p); }); });
  }

  /* ---------- 페이지 문구 (각 페이지에서 연필로 고침) ---------- */
  function pagesTab(p) {
    var list = [['index.html', '🏠', '첫 화면']].concat(TX.SECTIONS.filter(function (s) { return !s.optional; }).map(function (s) { return ['pages/' + s.page, s.emoji, s.title]; }),
      [['pages/events.html', '🗓️', '연수 일정'], ['pages/privacy.html', '🔐', '개인정보처리방침'], ['pages/terms.html', '📄', '이용약관·저작권']]);
    p.innerHTML = '<h2 class="section-title" style="margin-bottom:6px">페이지 문구</h2><p class="section-desc" style="margin-bottom:14px">페이지를 열면 구역마다 ✏️ 버튼이 보입니다. 누르면 그 자리에서 바로 고칠 수 있습니다.</p>' +
      '<div class="page-links">' + list.map(function (x) { return '<a href="' + CFG.BASE + x[0] + '"><span aria-hidden="true">' + x[1] + '</span>' + U.esc(x[2]) + '<span class="go" aria-hidden="true">✏️</span></a>'; }).join('') + '</div>' +
      '<p class="field-hint" style="margin-top:14px">바닥글의 운영 주체는 어느 페이지에서나 맨 아래에서 고칠 수 있고, 문의 이메일은 설정에서 바꿉니다.</p>';
  }

  /* ---------- 콘텐츠 ---------- */
  var postState = { status: '', q: '', page: 1 };
  function posts(p) {
    p.innerHTML = '<div class="section-head" style="margin-bottom:12px"><h2 class="section-title">콘텐츠 관리</h2><button type="button" class="btn btn-primary btn-sm" data-new>새 콘텐츠 등록</button></div>' +
      '<form class="filter-bar" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr) auto" data-filter>' +
      '<div class="field"><label for="a-q">검색</label><input class="input" id="a-q" name="q" type="search" value="' + U.esc(postState.q) + '"></div>' +
      '<div class="field"><label for="a-st">상태</label><select class="select" id="a-st" name="status"><option value="">전체(삭제 제외)</option>' +
      Object.keys(TX.STATUSES).map(function (k) { return '<option value="' + k + '"' + (postState.status === k ? ' selected' : '') + '>' + TX.STATUSES[k] + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><button class="btn btn-secondary" type="submit">찾기</button></div></form>' +
      '<div id="a-list" style="margin-top:16px"></div><div id="a-pager"></div>';
    p.querySelector('[data-new]').addEventListener('click', function () { editPost(null); });
    var f = p.querySelector('[data-filter]');
    f.addEventListener('submit', function (e) { e.preventDefault(); postState.q = f.q.value.trim(); postState.status = f.status.value; postState.page = 1; loadPosts(); });
    f.status.addEventListener('change', function () { f.requestSubmit(); });
    loadPosts();
  }
  function loadPosts() {
    var el = document.getElementById('a-list'), pg = document.getElementById('a-pager');
    if (!el) return;
    U.loading(el, 1);
    call('adminListPosts', { status: postState.status, q: postState.q, page: postState.page, pageSize: 20 }).then(function (r) {
      el.removeAttribute('aria-busy');
      if (!r.items.length) { pg.innerHTML = ''; return U.empty(el, '콘텐츠가 없습니다', '새 콘텐츠를 등록해 보세요.'); }
      el.innerHTML = '<div class="table-wrap"><table class="table"><caption>총 ' + r.total + '건</caption><thead><tr><th scope="col">제목</th><th scope="col">분류</th><th scope="col">상태</th><th scope="col">수정일</th><th scope="col">작업</th></tr></thead><tbody>' +
        r.items.map(function (x) {
          var acts = '<button type="button" class="btn btn-ghost btn-sm" data-act="edit" data-id="' + U.esc(x.id) + '">편집</button>';
          if (x.status !== 'published') acts += '<button type="button" class="btn btn-secondary btn-sm" data-act="published" data-id="' + U.esc(x.id) + '">게시</button>';
          if (x.status === 'submitted' || x.status === 'review') acts += '<button type="button" class="btn btn-ghost btn-sm" data-act="rejected" data-id="' + U.esc(x.id) + '">반려</button>';
          if (x.status === 'published') acts += '<button type="button" class="btn btn-ghost btn-sm" data-act="archived" data-id="' + U.esc(x.id) + '">보관</button>';
          acts += '<button type="button" class="btn btn-danger btn-sm" data-act="delete" data-id="' + U.esc(x.id) + '">삭제</button>';
          return '<tr><td>' + U.esc(x.title) + (x.visibility === 'private' ? ' <span class="badge">비공개</span>' : x.visibility === 'members' ? ' <span class="badge lock">🔒 회원 전용</span>' : '') + '</td><td>' + U.esc(U.catName(x.categoryId)) + '</td><td><span class="badge status-' + U.esc(x.status) + '">' + U.esc(TX.STATUSES[x.status] || x.status) + '</span></td><td>' + U.date(x.updatedAt) + '</td><td><div class="row-actions">' + acts + '</div></td></tr>';
        }).join('') + '</tbody></table></div>';
      el.querySelectorAll('[data-act]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-id'), act = b.getAttribute('data-act');
          if (act === 'edit') return editPost(id);
          if (act === 'delete') {
            return MT.confirm('콘텐츠 삭제', '이 콘텐츠를 삭제할까요? 공개 목록에서 사라지며, 기록은 보관(논리 삭제)되어 총괄 관리자가 복구할 수 있습니다.', '삭제', true).then(function (ok) {
              if (!ok) return;
              b.disabled = true;
              call('deletePost', { id: id }).then(function () { MT.toast('삭제했습니다'); MT.api.clearCache(); loadPosts(); }).catch(function (e) { b.disabled = false; MT.toast(e.message, { type: 'error' }); });
            });
          }
          if (act === 'rejected') return reject(id, b);
          b.disabled = true;
          call('reviewPost', { id: id, status: act }).then(function () { MT.toast(act === 'published' ? '게시했습니다' : '보관했습니다'); MT.api.clearCache(); loadPosts(); })
            .catch(function (e) { b.disabled = false; MT.toast(e.message, { type: 'error' }); });
        });
      });
      MT.pager(pg, { total: r.totalPages, current: r.page, onChange: function (n) { postState.page = n; loadPosts(); } });
    }).catch(function (e) { U.error(el, e, loadPosts); });
  }
  function reject(id, btn) {
    var box = document.createElement('div');
    box.innerHTML = '<div class="field"><label for="rej-note">반려 사유 (작성자에게 전달)</label><textarea class="textarea" id="rej-note" maxlength="1000" required></textarea></div>';
    MT.modal({ title: '반려하기', content: box, actions: [
      { label: '취소', onClick: function (e, m) { m.close(); } },
      { label: '반려', className: 'btn-danger', onClick: function (e, m) {
        var note = box.querySelector('textarea').value.trim();
        if (!note) { box.querySelector('textarea').focus(); MT.toast('반려 사유를 적어 주세요', { type: 'error' }); return; }
        e.target.disabled = true;
        call('reviewPost', { id: id, status: 'rejected', note: note }).then(function () { m.close(); MT.toast('반려했습니다'); loadPosts(); })
          .catch(function (err) { e.target.disabled = false; MT.toast(err.message, { type: 'error' }); });
      } }] });
  }

  function opts(values, sel, empty) {
    return (empty ? '<option value="">' + empty + '</option>' : '') + values.map(function (v) { var val = Array.isArray(v) ? v[0] : v, lab = Array.isArray(v) ? v[1] : v; return '<option value="' + U.esc(val) + '"' + (String(sel) === String(val) ? ' selected' : '') + '>' + U.esc(lab) + '</option>'; }).join('');
  }
  function catOptions(sel) {
    return TX.SECTIONS.map(function (s) { return '<optgroup label="' + U.esc(s.title) + '">' + s.cats.map(function (c) { return '<option value="' + c.id + '"' + (sel === c.id ? ' selected' : '') + '>' + U.esc(c.name) + '</option>'; }).join('') + '</optgroup>'; }).join('');
  }

  function editPost(id) {
    var load = id ? call('adminGetPost', { id: id }) : Promise.resolve(null);
    load.then(function (p) { openEditor(p); }).catch(function (e) { MT.toast(e.message, { type: 'error' }); });
  }
  function openEditor(p) {
    p = p || { resource: {}, tags: [], attachments: [], visibility: 'public', status: 'draft' };
    var r = p.resource || {};
    var form = document.createElement('form');
    form.id = 'post-form'; form.noValidate = true;
    form.innerHTML = '<div class="form-grid">' +
      '<div class="field full"><label for="pf-title">제목 *</label><input class="input" id="pf-title" name="title" maxlength="200" required value="' + U.esc(p.title) + '"></div>' +
      '<div class="field"><label for="pf-cat">분류 *</label><select class="select" id="pf-cat" name="categoryId" required>' + catOptions(p.categoryId) + '</select></div>' +
      '<div class="field"><label for="pf-type">유형</label><select class="select" id="pf-type" name="type">' + opts(Object.keys(TX.TYPES).map(function (k) { return [k, TX.TYPES[k]]; }), p.type || 'post') + '</select></div>' +
      '<div class="field full"><label for="pf-sum">요약</label><textarea class="textarea" id="pf-sum" name="summary" maxlength="500" style="min-height:70px">' + U.esc(p.summary) + '</textarea></div>' +
      '<div class="field full"><label for="pf-body">본문</label><textarea class="textarea" id="pf-body" name="body" maxlength="40000" style="min-height:220px">' + U.esc(p.body) + '</textarea><span class="field-hint">간단한 서식: ## 소제목, - 목록, **굵게**, [링크 글자](https://주소). HTML은 표시되지 않습니다.</span></div>' +
      '<div class="field"><label for="pf-region">지역</label><select class="select" id="pf-region" name="region">' + opts(TX.REGIONS, p.region, '선택 안 함') + '</select></div>' +
      '<div class="field"><label for="pf-level">학교급</label><select class="select" id="pf-level" name="schoolLevel">' + opts(TX.SCHOOL_LEVELS, p.schoolLevel, '선택 안 함') + '</select></div>' +
      '<div class="field"><label for="pf-sub">교과</label><select class="select" id="pf-sub" name="subject">' + opts(TX.SUBJECTS, p.subject, '선택 안 함') + '</select></div>' +
      '<div class="field"><label for="pf-tags">태그 (쉼표로 구분)</label><input class="input" id="pf-tags" name="tags" value="' + U.esc((p.tags || []).join(', ')) + '"></div>' +
      '<div class="field"><label for="pf-vis">공개 범위</label><select class="select" id="pf-vis" name="visibility">' + opts([['public', '전체 공개'], ['members', '회원 전용'], ['private', '비공개']], p.visibility) + '</select><span class="field-hint">회원 전용: 비회원에게는 제목과 요약만 보입니다.</span></div>' +
      '<div class="field" style="justify-content:flex-end"><label style="display:flex;gap:8px;align-items:center;min-height:44px"><input type="checkbox" name="featured"' + (p.featured ? ' checked' : '') + '> 이달의 추천 콘텐츠</label></div>' +
      '<fieldset class="full" style="border:1px solid var(--hairline);border-radius:16px;padding:14px"><legend style="padding:0 6px;font-weight:600">자료 정보(아카이브)</legend><div class="form-grid">' +
      '<div class="field"><label for="pf-org">발행기관</label><input class="input" id="pf-org" name="sourceOrg" maxlength="200" value="' + U.esc(r.sourceOrg) + '"></div>' +
      '<div class="field"><label for="pf-url">출처 URL</label><input class="input" id="pf-url" name="sourceUrl" type="url" maxlength="500" placeholder="https://" value="' + U.esc(r.sourceUrl) + '"></div>' +
      '<div class="field"><label for="pf-year">적용 연도</label><input class="input" id="pf-year" name="year" inputmode="numeric" maxlength="4" value="' + U.esc(r.year) + '"></div>' +
      '<div class="field"><label for="pf-issued">발행일</label><input class="input" id="pf-issued" name="issuedAt" type="date" value="' + U.esc(String(r.issuedAt || '').slice(0, 10)) + '"></div>' +
      '<div class="field"><label for="pf-ver">최종 확인일</label><input class="input" id="pf-ver" name="verifiedAt" type="date" value="' + U.esc(String(r.verifiedAt || '').slice(0, 10)) + '"></div>' +
      '<div class="field"><label for="pf-lic">이용 조건</label><input class="input" id="pf-lic" name="license" maxlength="200" placeholder="예: CC BY-NC 4.0, 원문 링크만 제공" value="' + U.esc(r.license) + '"></div>' +
      '<div class="field"><label for="pf-rev">버전 표기</label><input class="input" id="pf-rev" name="revision" maxlength="50" placeholder="예: 2026 개정" value="' + U.esc(r.revision) + '"></div>' +
      '<div class="field"><label for="pf-rst">버전 상태</label><select class="select" id="pf-rst" name="resourceStatus">' + opts([['current', '최신'], ['superseded', '이전 버전']], r.status || 'current') + '</select></div>' +
      '</div></fieldset>' +
      '<div class="field full"><span class="label">첨부 파일</span><ul class="attach-list" data-attach></ul>' +
      '<label class="btn btn-ghost btn-sm" style="align-self:flex-start;margin-top:6px"><input type="file" data-file class="sr-only" accept=".pdf,.hwp,.hwpx,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.zip">파일 올리기 (10MB 이하)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" data-file-private> 관리자만 보는 파일로 올리기</label>' +
      '<span class="field-hint">학생·교사 얼굴이나 이름이 담긴 파일은 공개 동의를 확인했거나 비식별 처리한 경우에만 공개로 올려 주세요.</span></div>' +
      '<p class="field-error full" data-err role="alert"></p></div>';

    var attachments = (p.attachments || []).slice();
    var list = form.querySelector('[data-attach]');
    function drawAttach() {
      list.innerHTML = attachments.map(function (a, i) { return '<li style="display:flex;gap:8px;align-items:center"><span style="flex:1">📎 ' + U.esc(a.name) + (a.visibility === 'private' ? ' (비공개)' : '') + '</span><button type="button" class="btn btn-ghost btn-sm" data-rm="' + i + '">빼기</button></li>'; }).join('');
      list.querySelectorAll('[data-rm]').forEach(function (b) { b.addEventListener('click', function () { attachments.splice(+b.getAttribute('data-rm'), 1); drawAttach(); }); });
    }
    drawAttach();
    form.querySelector('[data-file]').addEventListener('change', function (e) {
      var file = e.target.files[0]; e.target.value = '';
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) { MT.toast('10MB 이하 파일만 올릴 수 있습니다', { type: 'error' }); return; }
      var priv = form.querySelector('[data-file-private]').checked;
      var reader = new FileReader();
      reader.onload = function () {
        MT.toast('파일을 올리는 중입니다…', { type: 'info' });
        call('uploadFile', { name: file.name, mimeType: file.type || 'application/octet-stream', base64: String(reader.result).split(',')[1], visibility: priv ? 'private' : form.elements.visibility.value === 'public' ? 'public' : 'members' })
          .then(function (f) { attachments.push(f); drawAttach(); MT.toast('파일을 올렸습니다'); })
          .catch(function (err) { MT.toast(err.message, { type: 'error' }); });
      };
      reader.readAsDataURL(file);
    });

    var requestId = MT.api.uuid(), dirty = false, saving = false;
    form.addEventListener('input', function () { dirty = true; requestId = MT.api.uuid(); });

    function collect(status) {
      var f = form.elements;
      return {
        id: p.id || '', baseVersion: p.version || 0, status: status,
        title: f.title.value.trim(), categoryId: f.categoryId.value, type: f.type.value, summary: f.summary.value.trim(), body: f.body.value,
        region: f.region.value, schoolLevel: f.schoolLevel.value, subject: f.subject.value,
        tags: f.tags.value.split(',').map(function (t) { return t.trim(); }).filter(Boolean),
        visibility: f.visibility.value, featured: f.featured.checked,
        attachmentIds: attachments.map(function (a) { return a.id; }),
        resource: { sourceOrg: f.sourceOrg.value.trim(), sourceUrl: f.sourceUrl.value.trim(), year: f.year.value.trim(), issuedAt: f.issuedAt.value, verifiedAt: f.verifiedAt.value, license: f.license.value.trim(), revision: f.revision.value.trim(), status: f.resourceStatus.value }
      };
    }
    function save(status, btn, modal) {
      if (saving) return;
      var err = form.querySelector('[data-err]'); err.textContent = '';
      var data = collect(status);
      if (!data.title) { err.textContent = '제목을 입력해 주세요.'; form.elements.title.focus(); return; }
      if (data.resource.sourceUrl && !/^https?:\/\//i.test(data.resource.sourceUrl)) { err.textContent = '출처 URL은 http:// 또는 https:// 로 시작해야 합니다.'; form.elements.sourceUrl.focus(); return; }
      if (data.resource.year && !/^\d{4}$/.test(data.resource.year)) { err.textContent = '적용 연도는 네 자리 숫자로 입력해 주세요.'; form.elements.year.focus(); return; }
      saving = true;
      var btns = modal.el.querySelectorAll('.modal-foot .btn'); btns.forEach(function (b) { b.disabled = true; });
      var label = btn.textContent; btn.innerHTML = '<span class="spinner" aria-hidden="true"></span> 저장 중';
      call(p.id ? 'updatePost' : 'submitPost', data, requestId).then(function (res) {
        dirty = false; saving = false; modal.close();
        MT.api.clearCache();
        MT.toast(status === 'published' ? '게시했습니다' : '저장했습니다');
        if (current === 'posts') loadPosts(); else show();
        return res;
      }).catch(function (e) {
        saving = false; btns.forEach(function (b) { b.disabled = false; }); btn.textContent = label;
        if (e.code !== 'NETWORK' && e.code !== 'TIMEOUT') requestId = MT.api.uuid();
        err.textContent = e.code === 'CONFLICT' ? '다른 관리자가 먼저 이 글을 수정했습니다. 입력한 내용을 따로 복사해 두고 창을 닫았다가 다시 열어 주세요.' : e.message + ' 입력한 내용은 그대로 남아 있으니 다시 시도할 수 있습니다.';
        MT.toast('저장하지 못했습니다', { type: 'error' });
      });
    }
    var m = MT.modal({
      title: p.id ? '콘텐츠 편집' : '새 콘텐츠 등록', content: form, wide: true,
      onBeforeClose: function () {
        if (saving) return false;
        if (!dirty) return true;
        MT.confirm('저장하지 않은 내용', '저장하지 않은 내용이 있습니다. 창을 닫을까요?', '닫기', true).then(function (ok) { if (ok) { dirty = false; m.close(); } });
        return false;
      },
      actions: [
        { label: '임시저장', onClick: function (e, mm) { save('draft', e.target, mm); } },
        { label: '게시', className: 'btn-primary', onClick: function (e, mm) { save('published', e.target, mm); } }
      ]
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); });
  }

  /* ---------- 일정 ---------- */
  function eventsTab(p) {
    call('adminListEvents', {}).then(function (r) {
      p.innerHTML = '<div class="section-head" style="margin-bottom:12px"><h2 class="section-title">연수 일정</h2><button type="button" class="btn btn-primary btn-sm" data-new>일정 추가</button></div>' +
        (r.items.length ? '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">일정</th><th scope="col">기간</th><th scope="col">지역</th><th scope="col">상태</th><th scope="col">작업</th></tr></thead><tbody>' +
          r.items.map(function (e, i) { return '<tr><td>' + U.esc(e.title) + '</td><td>' + U.date(e.startAt) + (e.endAt ? ' ~ ' + U.date(e.endAt) : '') + '</td><td>' + U.esc(e.region) + '</td><td>' + (e.status === 'published' ? '공개' : '비공개') + '</td><td><div class="row-actions"><button type="button" class="btn btn-ghost btn-sm" data-i="' + i + '">편집</button><button type="button" class="btn btn-danger btn-sm" data-del="' + U.esc(e.id) + '">삭제</button></div></td></tr>'; }).join('') +
          '</tbody></table></div>' : '<div class="state-box"><strong>등록된 일정이 없습니다</strong></div>');
      p.querySelector('[data-new]').addEventListener('click', function () { editEvent({}); });
      p.querySelectorAll('[data-i]').forEach(function (b) { b.addEventListener('click', function () { editEvent(r.items[+b.getAttribute('data-i')]); }); });
      p.querySelectorAll('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          MT.confirm('일정 삭제', '이 일정을 삭제할까요?', '삭제', true).then(function (ok) {
            if (!ok) return;
            call('deleteEvent', { id: b.getAttribute('data-del') }).then(function () { MT.toast('삭제했습니다'); MT.api.clearCache(); show(); }).catch(function (e) { MT.toast(e.message, { type: 'error' }); });
          });
        });
      });
    }).catch(function (e) { fail(p, e, function () { eventsTab(p); }); });
  }
  function editEvent(ev) {
    var f = document.createElement('form'); f.noValidate = true;
    f.innerHTML = '<div class="form-grid"><div class="field full"><label for="ev-t">일정 이름 *</label><input class="input" id="ev-t" name="title" maxlength="200" value="' + U.esc(ev.title) + '"></div>' +
      '<div class="field"><label for="ev-o">주최</label><input class="input" id="ev-o" name="organizer" maxlength="100" value="' + U.esc(ev.organizer) + '"></div>' +
      '<div class="field"><label for="ev-r">지역</label><select class="select" id="ev-r" name="region">' + opts(TX.REGIONS, ev.region || '전국') + '</select></div>' +
      '<div class="field"><label for="ev-s">시작일 *</label><input class="input" id="ev-s" name="startAt" type="date" value="' + U.esc(String(ev.startAt || '').slice(0, 10)) + '"></div>' +
      '<div class="field"><label for="ev-e">종료일</label><input class="input" id="ev-e" name="endAt" type="date" value="' + U.esc(String(ev.endAt || '').slice(0, 10)) + '"></div>' +
      '<div class="field"><label for="ev-v">장소</label><input class="input" id="ev-v" name="venue" maxlength="100" value="' + U.esc(ev.venue) + '"></div>' +
      '<div class="field"><label for="ev-l">안내 링크</label><input class="input" id="ev-l" name="link" type="url" placeholder="https://" value="' + U.esc(ev.link) + '"></div>' +
      '<div class="field"><label for="ev-st">상태</label><select class="select" id="ev-st" name="status">' + opts([['published', '공개'], ['hidden', '비공개']], ev.status || 'published') + '</select></div>' +
      '<p class="field-error full" data-err role="alert"></p></div>';
    var rid = MT.api.uuid();
    f.addEventListener('input', function () { rid = MT.api.uuid(); });
    MT.modal({ title: ev.id ? '일정 편집' : '일정 추가', content: f, actions: [
      { label: '취소', onClick: function (e, m) { m.close(); } },
      { label: '저장', className: 'btn-primary', onClick: function (e, m) {
        var el = f.elements, err = f.querySelector('[data-err]');
        var data = { id: ev.id || '', title: el.title.value.trim(), organizer: el.organizer.value.trim(), region: el.region.value, startAt: el.startAt.value, endAt: el.endAt.value, venue: el.venue.value.trim(), link: el.link.value.trim(), status: el.status.value };
        if (!data.title || !data.startAt) { err.textContent = '일정 이름과 시작일을 입력해 주세요.'; return; }
        if (data.endAt && data.endAt < data.startAt) { err.textContent = '종료일은 시작일보다 빠를 수 없습니다.'; return; }
        if (data.link && !/^https?:\/\//i.test(data.link)) { err.textContent = '링크는 http:// 또는 https:// 로 시작해야 합니다.'; return; }
        e.target.disabled = true;
        call('saveEvent', data, rid).then(function () { m.close(); MT.toast('저장했습니다'); MT.api.clearCache(); show(); })
          .catch(function (x) { e.target.disabled = false; err.textContent = x.message; });
      } }] });
  }

  /* ---------- 현황 통계 ---------- */
  function statsTab(p) {
    call('adminListStatistics', {}).then(function (r) {
      p.innerHTML = '<div class="section-head" style="margin-bottom:12px"><h2 class="section-title">전국 현황 통계</h2><button type="button" class="btn btn-primary btn-sm" data-new>현황 추가</button></div>' +
        '<div class="notice-bar info" style="margin-bottom:14px"><span aria-hidden="true">ℹ️</span><span>출처 URL과 확인일이 모두 있는 항목만 공개 화면에 표시됩니다.</span></div>' +
        (r.items.length ? '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">연도</th><th scope="col">지역</th><th scope="col">학교급</th><th scope="col">인원</th><th scope="col">확인일</th><th scope="col">작업</th></tr></thead><tbody>' +
          r.items.map(function (s) { return '<tr><td>' + U.esc(s.year) + '</td><td>' + U.esc(s.region) + '</td><td>' + U.esc(s.schoolLevel || '전체') + '</td><td>' + U.esc(s.count) + '</td><td>' + U.date(s.verifiedAt) + '</td><td><button type="button" class="btn btn-danger btn-sm" data-del="' + U.esc(s.id) + '">삭제</button></td></tr>'; }).join('') + '</tbody></table></div>'
          : '<div class="state-box"><strong>등록된 현황이 없습니다</strong><p>공식 기관이 발표한 자료만 출처와 함께 등록해 주세요.</p></div>');
      p.querySelector('[data-new]').addEventListener('click', function () {
        var f = document.createElement('form'); f.noValidate = true;
        f.innerHTML = '<div class="form-grid"><div class="field"><label for="st-y">연도 *</label><input class="input" id="st-y" name="year" inputmode="numeric" maxlength="4"></div>' +
          '<div class="field"><label for="st-r">지역 *</label><select class="select" id="st-r" name="region">' + opts(TX.REGIONS, '전국') + '</select></div>' +
          '<div class="field"><label for="st-l">학교급</label><select class="select" id="st-l" name="schoolLevel">' + opts(TX.SCHOOL_LEVELS, '', '전체') + '</select></div>' +
          '<div class="field"><label for="st-c">인원 *</label><input class="input" id="st-c" name="count" inputmode="numeric"></div>' +
          '<div class="field"><label for="st-u">출처 URL *</label><input class="input" id="st-u" name="sourceUrl" type="url" placeholder="https://"></div>' +
          '<div class="field"><label for="st-v">확인일 *</label><input class="input" id="st-v" name="verifiedAt" type="date"></div><p class="field-error full" data-err role="alert"></p></div>';
        MT.modal({ title: '현황 추가', content: f, actions: [{ label: '취소', onClick: function (e, m) { m.close(); } }, { label: '저장', className: 'btn-primary', onClick: function (e, m) {
          var el = f.elements, d = { year: el.year.value.trim(), region: el.region.value, schoolLevel: el.schoolLevel.value, count: el.count.value.trim(), sourceUrl: el.sourceUrl.value.trim(), verifiedAt: el.verifiedAt.value };
          if (!/^\d{4}$/.test(d.year) || !/^\d+$/.test(d.count) || !/^https?:\/\//i.test(d.sourceUrl) || !d.verifiedAt) { f.querySelector('[data-err]').textContent = '연도(4자리), 인원(숫자), 출처 URL, 확인일을 모두 정확히 입력해 주세요.'; return; }
          e.target.disabled = true;
          call('saveStatistic', d).then(function () { m.close(); MT.toast('저장했습니다'); MT.api.clearCache(); show(); }).catch(function (x) { e.target.disabled = false; f.querySelector('[data-err]').textContent = x.message; });
        } }] });
      });
      p.querySelectorAll('[data-del]').forEach(function (b) { b.addEventListener('click', function () { MT.confirm('현황 삭제', '이 항목을 삭제할까요?', '삭제', true).then(function (ok) { if (ok) call('deleteStatistic', { id: b.getAttribute('data-del') }).then(function () { MT.toast('삭제했습니다'); show(); }).catch(function (e) { MT.toast(e.message, { type: 'error' }); }); }); }); });
    }).catch(function (e) { fail(p, e, function () { statsTab(p); }); });
  }

  /* ---------- 회원 (총괄 관리자) ---------- */
  function users(p) {
    call('manageUsers', { op: 'list' }).then(function (r) {
      var wait = r.items.filter(function (u) { return u.status === 'pending'; }), rest = r.items.filter(function (u) { return u.status !== 'pending'; });
      function info(u) { return U.esc([u.position, u.school, u.region, u.schoolLevel, u.subject].filter(Boolean).join(' · ') || '-'); }
      p.innerHTML = '<h2 class="section-title" style="margin-bottom:12px">회원 관리</h2>' +
        '<h3 class="member-h">승인 대기 <strong>' + wait.length + '</strong>명</h3>' +
        (wait.length ? '<ul class="apply-list">' + wait.map(function (u) {
          return '<li><div><strong>' + U.esc(u.displayName) + '</strong><span>' + info(u) + '</span><span>' + U.esc(u.email) + ' · ' + U.date(u.createdAt) + ' 신청</span></div><div class="row-actions"><button type="button" class="btn btn-primary btn-sm" data-ok="' + U.esc(u.id) + '">승인</button><button type="button" class="btn btn-ghost btn-sm" data-rm="' + U.esc(u.id) + '">거절</button></div></li>';
        }).join('') + '</ul><p class="field-hint">이메일 주소만으로는 수석교사 여부를 알 수 없습니다. 소속을 확인한 뒤 승인해 주세요. 거절하면 신청 정보가 삭제됩니다.</p>' : '<p class="section-desc">기다리는 신청이 없습니다.</p>') +
        '<h3 class="member-h">회원 <strong>' + rest.length + '</strong>명</h3>' +
        (rest.length ? '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">이름</th><th scope="col">소속</th><th scope="col">역할</th><th scope="col">상태</th><th scope="col">작업</th></tr></thead><tbody>' + rest.map(function (u) {
          var self = u.id === me.id, id = U.esc(u.id), dis = self ? ' disabled' : '';
          return '<tr><td>' + U.esc(u.displayName) + '<br><span class="field-hint">' + U.esc(u.email) + '</span></td><td>' + info(u) + '</td>' +
            '<td><select class="select" aria-label="' + U.esc(u.displayName) + ' 역할" data-role="' + id + '"' + dis + '>' + opts(Object.keys(ROLE_LABEL).map(function (k) { return [k, ROLE_LABEL[k]]; }), u.role) + '</select></td>' +
            '<td><select class="select" aria-label="' + U.esc(u.displayName) + ' 상태" data-status="' + id + '"' + dis + '>' + opts(Object.keys(USER_STATUS).map(function (k) { return [k, USER_STATUS[k]]; }), u.status) + '</select></td>' +
            '<td>' + (self || u.role === 'super_admin' ? '' : '<button type="button" class="btn btn-danger btn-sm" data-rm="' + id + '">삭제</button>') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="section-desc">승인된 회원이 없습니다.</p>');
      function send(op, id, value, done) {
        return call('manageUsers', { op: op, id: id, value: value }).then(function () { MT.toast(done); users(p); }).catch(function (e) { MT.toast(e.message, { type: 'error' }); users(p); });
      }
      p.querySelectorAll('[data-ok]').forEach(function (b) { b.addEventListener('click', function () { b.disabled = true; send('setStatus', b.getAttribute('data-ok'), 'active', '승인했습니다'); }); });
      p.querySelectorAll('[data-rm]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-rm'), u = r.items.filter(function (x) { return x.id === id; })[0], w = u.status === 'pending';
          MT.confirm(w ? '가입 거절' : '회원 삭제', u.displayName + ' 님의 ' + (w ? '신청' : '회원') + ' 정보를 삭제할까요? 되돌릴 수 없습니다.', w ? '거절' : '삭제', true).then(function (ok) { if (ok) send('remove', id, '', w ? '거절했습니다' : '삭제했습니다'); });
        });
      });
      p.querySelectorAll('[data-role],[data-status]').forEach(function (s) {
        s.addEventListener('change', function () {
          var isRole = s.hasAttribute('data-role');
          s.disabled = true;
          send(isRole ? 'setRole' : 'setStatus', s.getAttribute(isRole ? 'data-role' : 'data-status'), s.value, '변경했습니다');
        });
      });
    }).catch(function (e) { fail(p, e, function () { users(p); }); });
  }

  /* ---------- 설정 (총괄 관리자) ---------- */
  function settings(p) {
    call('getAdminSettings', {}).then(function (s) {
      var f = document.createElement('form'); f.className = 'panel'; f.noValidate = true;
      f.innerHTML = '<h2 class="section-title" style="margin-bottom:14px">사이트 설정</h2><div class="form-grid">' +
        '<div class="field"><label for="s-name">사이트 이름 (브라우저 탭 제목과 동기화)</label><input class="input" id="s-name" name="appName" maxlength="60" value="' + U.esc(s.appName) + '"></div>' +
        '<div class="field"><label for="s-contact">문의 이메일</label><input class="input" id="s-contact" name="contact" type="email" maxlength="120" value="' + U.esc(s.contact) + '"></div>' +
        '<div class="field full"><label for="s-desc">사이트 설명</label><input class="input" id="s-desc" name="description" maxlength="200" value="' + U.esc(s.description) + '"></div>' +
        '<p class="field-error full" data-err role="alert"></p></div><div class="modal-foot"><button class="btn btn-primary" type="submit">저장</button></div>';
      p.innerHTML = ''; p.appendChild(f);
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var b = f.querySelector('[type=submit]'); b.disabled = true;
        call('updateSettings', { appName: f.appName.value.trim(), contact: f.contact.value.trim(), description: f.description.value.trim() })
          .then(function () { b.disabled = false; MT.api.clearCache(); MT.toast('설정을 저장했습니다'); })
          .catch(function (x) { b.disabled = false; f.querySelector('[data-err]').textContent = x.message; });
      });
    }).catch(function (e) { fail(p, e, function () { settings(p); }); });
  }

  /* ---------- 감사 로그 (총괄 관리자) ---------- */
  function logs(p) {
    call('listAuditLogs', { pageSize: 100 }).then(function (r) {
      p.innerHTML = '<h2 class="section-title" style="margin-bottom:12px">감사 로그 (최근 100건)</h2>' +
        (r.items.length ? '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">시각</th><th scope="col">사용자</th><th scope="col">작업</th><th scope="col">대상</th><th scope="col">결과</th></tr></thead><tbody>' +
          r.items.map(function (l) { return '<tr><td>' + U.esc(new Date(l.timestamp).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })) + '</td><td>' + U.esc(l.actorEmail || l.actorId) + '</td><td>' + U.esc(l.action) + '</td><td>' + U.esc(l.targetType + ' ' + l.targetId) + '</td><td>' + U.esc(l.result) + '</td></tr>'; }).join('') + '</tbody></table></div>'
          : '<div class="state-box"><strong>기록이 없습니다</strong></div>');
    }).catch(function (e) { fail(p, e, function () { logs(p); }); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    root = document.getElementById('admin-root');
    if (root) resumeSession();
  });
})();
