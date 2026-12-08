/* =========================================================
   공개 사이트 스크립트 (app.js)
   - 공통: 모바일 메뉴, 헤더 검색, 설정(사이트 이름) 동기화, 예시 데이터 안내, 접근 가능한 모달
   - 페이지: home / section / post / search (body[data-page])
   ========================================================= */
(function () {
  'use strict';
  var CFG = window.MT_CONFIG, TX = window.MT_TAXONOMY, MT = window.MT;
  var BASE = CFG.BASE;

  /* =================== 유틸 =================== */
  var U = MT.util = {};
  U.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };
  // 허용 프로토콜만 통과 (javascript:, data: 등 차단)
  U.safeUrl = function (url) {
    var s = String(url || '').trim();
    if (!s) return '';
    if (/^(https?:|mailto:)/i.test(s)) return s;
    if (/^[/#?]/.test(s) || /^[\w\-./]+\.html(\?.*)?$/.test(s)) return s;
    return '';
  };
  var dateFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
  U.date = function (iso) {
    if (!iso) return '';
    var d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + 'T00:00:00+09:00' : iso);
    if (isNaN(d)) return U.esc(iso);
    return dateFmt.format(d).replace(/\.\s?/g, '.').replace(/\.$/, '');
  };
  U.datePartsKST = function (iso) {
    var d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + 'T00:00:00+09:00' : iso);
    var p = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' }).formatToParts(d);
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    return o;
  };
  U.params = function () { return Object.fromEntries(new URLSearchParams(location.search)); };
  U.link = function (path) { return BASE + path; };
  U.postUrl = function (id) { return BASE + 'pages/post.html?id=' + encodeURIComponent(id); };

  // 안전한 간이 마크다운: 모든 HTML을 이스케이프한 뒤 제한된 문법만 변환
  U.markdown = function (text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    var out = [], list = null, para = [];
    function inline(s) {
      s = U.esc(s);
      s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
      s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, t, url) {
        var u = U.safeUrl(url.replace(/&amp;/g, '&'));
        if (!u) return t;
        var ext = /^https?:/i.test(u);
        return '<a href="' + U.esc(u) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + t + (ext ? '<span class="sr-only"> (새 창)</span>' : '') + '</a>';
      });
      return s;
    }
    function flushPara() { if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; } }
    function flushList() { if (list) { out.push('<' + list.tag + '>' + list.items.map(function (i) { return '<li>' + inline(i) + '</li>'; }).join('') + '</' + list.tag + '>'); list = null; } }
    lines.forEach(function (line) {
      var m;
      if (!line.trim()) { flushPara(); flushList(); return; }
      if ((m = line.match(/^(#{2,3})\s+(.*)$/))) { flushPara(); flushList(); var lv = m[1].length; out.push('<h' + lv + '>' + inline(m[2]) + '</h' + lv + '>'); return; }
      if ((m = line.match(/^>\s?(.*)$/))) { flushPara(); flushList(); out.push('<blockquote>' + inline(m[1]) + '</blockquote>'); return; }
      if ((m = line.match(/^\s*[-*]\s+(.*)$/))) { flushPara(); if (!list || list.tag !== 'ul') { flushList(); list = { tag: 'ul', items: [] }; } list.items.push(m[1]); return; }
      if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { flushPara(); if (!list || list.tag !== 'ol') { flushList(); list = { tag: 'ol', items: [] }; } list.items.push(m[1]); return; }
      flushList(); para.push(line);
    });
    flushPara(); flushList();
    return out.join('\n');
  };

  U.catName = function (id) { var c = TX.category(id); return c ? c.name : ''; };
  U.sectionOf = function (id) { return TX.section(String(id || '').split('.')[0]); };

  /* =================== 상태 화면 =================== */
  U.loading = function (el, n) {
    var h = '';
    for (var i = 0; i < (n || 3); i++) h += '<div class="sk-card" aria-hidden="true"><div class="skeleton sk-line" style="width:30%"></div><div class="skeleton sk-title"></div><div class="skeleton sk-line"></div><div class="skeleton sk-line" style="width:70%"></div></div>';
    el.setAttribute('aria-busy', 'true');
    el.innerHTML = h + '<span class="sr-only">불러오는 중입니다</span>';
  };
  U.empty = function (el, title, desc, actionHtml) {
    el.removeAttribute('aria-busy');
    el.innerHTML = '<div class="state-box" style="grid-column:1/-1"><span class="ico" aria-hidden="true">🗂️</span><strong>' + U.esc(title) + '</strong>' + (desc ? '<p>' + U.esc(desc) + '</p>' : '') + (actionHtml || '') + '</div>';
  };
  U.error = function (el, err, retry) {
    el.removeAttribute('aria-busy');
    el.innerHTML = '<div class="state-box error" role="alert" style="grid-column:1/-1"><span class="ico" aria-hidden="true">⚠️</span><strong>자료를 불러오지 못했습니다</strong><p>' + U.esc((err && err.message) || '잠시 후 다시 시도해 주세요.') + '</p><button type="button" class="btn btn-secondary btn-sm" data-retry>다시 시도</button></div>';
    var b = el.querySelector('[data-retry]');
    if (b && retry) b.addEventListener('click', retry);
  };

  /* =================== 카드 =================== */
  U.card = function (p, i) {
    var sec = U.sectionOf(p.categoryId);
    var tone = TX.TONES[(i || 0) % TX.TONES.length];
    var meta = [];
    if (p.publishedAt) meta.push('<time datetime="' + U.esc(p.publishedAt) + '">' + U.date(p.publishedAt) + '</time>');
    if (p.region) meta.push(U.esc(p.region));
    if (p.schoolLevel) meta.push(U.esc(p.schoolLevel));
    if (p.subject) meta.push(U.esc(p.subject));
    var badges = '<span class="badge cat">' + U.esc(U.catName(p.categoryId) || (sec ? sec.title : '')) + '</span>';
    if (p.sample) badges += '<span class="badge sample" title="실제 자료가 아닌 화면 구성용 예시입니다">예시</span>';
    if (p.resource && p.resource.status === 'superseded') badges += '<span class="badge old">이전 버전</span>';
    return '<article class="post-card"><div class="card-band tone-' + tone + '" aria-hidden="true"></div>' +
      '<div class="card-top">' + badges + '</div>' +
      '<h3><a href="' + U.postUrl(p.id) + '">' + U.esc(p.title) + '</a></h3>' +
      (p.summary ? '<p class="summary">' + U.esc(p.summary) + '</p>' : '') +
      '<div class="meta">' + meta.join('<span aria-hidden="true">·</span>') + '</div></article>';
  };

  /* =================== 모달 (접근성: 초점 가두기, Esc·배경 클릭 닫기, 초점 복원) =================== */
  MT.modal = function (opts) {
    var prev = document.activeElement;
    var back = document.createElement('div');
    back.className = 'modal-backdrop';
    var id = 'm-' + Math.random().toString(36).slice(2, 8);
    back.innerHTML = '<div class="modal ' + (opts.wide ? 'wide' : '') + '" role="dialog" aria-modal="true" aria-labelledby="' + id + '">' +
      '<div class="modal-head"><h2 id="' + id + '"></h2><button type="button" class="icon-btn" data-close aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
      '<div class="modal-body"></div><div class="modal-foot"></div></div>';
    back.querySelector('h2').textContent = opts.title || '';
    var body = back.querySelector('.modal-body'), foot = back.querySelector('.modal-foot');
    if (typeof opts.content === 'string') body.innerHTML = opts.content; else if (opts.content) body.appendChild(opts.content);
    (opts.actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.type = a.submit ? 'submit' : 'button';
      b.className = 'btn ' + (a.className || 'btn-ghost');
      b.textContent = a.label;
      if (a.form) b.setAttribute('form', a.form);
      b.addEventListener('click', function (e) { if (a.onClick) a.onClick(e, api); });
      foot.appendChild(b);
    });
    if (!foot.children.length) foot.remove();
    document.body.appendChild(back);
    document.body.style.overflow = 'hidden';
    var dialog = back.querySelector('.modal');
    function focusables() { return Array.prototype.filter.call(dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'), function (el) { return el.offsetParent !== null; }); }
    function close() {
      if (opts.onBeforeClose && opts.onBeforeClose() === false) return;
      document.removeEventListener('keydown', onKey, true);
      back.remove();
      if (!document.querySelector('.modal-backdrop')) document.body.style.overflow = '';
      if (prev && prev.focus) prev.focus();
      if (opts.onClose) opts.onClose();
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key === 'Tab') {
        var f = focusables(); if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown', onKey, true);
    back.addEventListener('mousedown', function (e) { if (e.target === back) close(); });
    back.querySelector('[data-close]').addEventListener('click', close);
    var auto = dialog.querySelector('[autofocus]') || focusables()[1] || focusables()[0];
    if (auto) auto.focus();
    var api = { close: close, el: dialog, body: body };
    return api;
  };
  MT.confirm = function (title, message, okLabel, danger) {
    return new Promise(function (resolve) {
      var done = false;
      var p = document.createElement('p'); p.textContent = message;
      MT.modal({
        title: title, content: p,
        onClose: function () { if (!done) resolve(false); },
        actions: [
          { label: '취소', onClick: function (e, m) { m.close(); } },
          { label: okLabel || '확인', className: danger ? 'btn-danger' : 'btn-primary', onClick: function (e, m) { done = true; resolve(true); m.close(); } }
        ]
      });
    });
  };

  /* =================== 공통 레이아웃 =================== */
  function initHeader() {
    var toggle = document.querySelector('.menu-toggle'), nav = document.getElementById('mobile-nav');
    if (toggle && nav) {
      var setOpen = function (v) {
        nav.hidden = !v;
        toggle.setAttribute('aria-expanded', String(v));
        toggle.setAttribute('aria-label', v ? '메뉴 닫기' : '메뉴 열기');
        document.body.classList.toggle('nav-open', v);
        if (v) { var f = nav.querySelector('a,button'); if (f) f.focus(); }
      };
      toggle.addEventListener('click', function () { setOpen(nav.hidden); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !nav.hidden) { setOpen(false); toggle.focus(); } });
      window.matchMedia('(min-width:1200px)').addEventListener('change', function (m) { if (m.matches) setOpen(false); });
      nav.querySelectorAll('.m-expand').forEach(function (b) {
        b.addEventListener('click', function () {
          var sub = document.getElementById(b.getAttribute('aria-controls'));
          var v = b.getAttribute('aria-expanded') !== 'true';
          b.setAttribute('aria-expanded', String(v)); sub.hidden = !v;
        });
      });
    }
    var sBtn = document.querySelector('.search-toggle'), sBox = document.getElementById('header-search');
    if (sBtn && sBox) {
      sBtn.addEventListener('click', function () {
        var v = sBox.hidden;
        sBox.hidden = !v; sBtn.setAttribute('aria-expanded', String(v));
        if (v) sBox.querySelector('input').focus();
      });
      sBox.addEventListener('keydown', function (e) { if (e.key === 'Escape') { sBox.hidden = true; sBtn.setAttribute('aria-expanded', 'false'); sBtn.focus(); } });
    }
  }

  function initSettings() {
    MT.api.get('getSettings').then(function (s) {
      if (!s || !s.appName) return;
      document.querySelectorAll('[data-app-name]').forEach(function (el) { el.textContent = s.appName; });
      var t = document.title, idx = t.lastIndexOf(' | ');
      document.title = idx >= 0 ? t.slice(0, idx) + ' | ' + s.appName : s.appName;
      if (s.contact) document.querySelectorAll('[data-contact]').forEach(function (el) {
        var mail = U.safeUrl('mailto:' + s.contact);
        el.innerHTML = mail ? '<a href="' + U.esc(mail) + '">' + U.esc(s.contact) + '</a>' : U.esc(s.contact);
      });
    }).catch(function () { /* 설정을 못 불러와도 기본 이름을 유지 */ });
  }

  function initSampleNotice() {
    if (MT.api.isLive()) return;
    document.querySelectorAll('[data-sample-notice]').forEach(function (el) {
      el.hidden = false;
      el.innerHTML = '<div class="notice-bar" role="note"><span aria-hidden="true">📌</span><span><strong>예시 데이터로 표시 중입니다.</strong> 아래 자료는 화면 구성을 확인하기 위한 예시이며 실제 실적이나 공식 자료가 아닙니다. 운영 API가 연결되면 실제 등록 자료로 바뀝니다.</span></div>';
    });
  }

  /* =================== 메인 =================== */
  function home() {
    function fillMini(el, params, emptyMsg) {
      MT.api.get('listPosts', Object.assign({ pageSize: 5 }, params)).then(function (r) {
        if (!r.items.length) { el.innerHTML = '<li class="state-box" style="padding:24px"><p>' + U.esc(emptyMsg) + '</p></li>'; return; }
        el.innerHTML = r.items.map(function (p) {
          return '<li><a href="' + U.postUrl(p.id) + '"><span class="t">' + (p.sample ? '<span class="badge sample">예시</span> ' : '') + U.esc(p.title) + '</span><span class="d">' + U.date(p.publishedAt) + '</span></a></li>';
        }).join('');
      }).catch(function (e) { el.innerHTML = '<li class="state-box error" style="padding:24px"><p>' + U.esc(e.message) + '</p></li>'; });
    }
    function fillCards(el, params, emptyMsg) {
      U.loading(el, 3);
      var run = function () {
        MT.api.get('listPosts', Object.assign({ pageSize: 3 }, params)).then(function (r) {
          el.removeAttribute('aria-busy');
          if (!r.items.length) return U.empty(el, '준비 중입니다', emptyMsg);
          el.innerHTML = r.items.map(U.card).join('');
        }).catch(function (e) { U.error(el, e, run); });
      };
      run();
    }
    var news = document.getElementById('home-news'); if (news) fillMini(news, { section: 'community' }, '등록된 소식이 아직 없습니다.');
    var brief = document.getElementById('home-briefing'); if (brief) fillMini(brief, { category: 'research.briefing' }, '연구 브리핑을 준비하고 있습니다.');
    var lessons = document.getElementById('home-lessons'); if (lessons) fillCards(lessons, { section: 'lessons' }, '수업 자료를 준비하고 있습니다.');
    var feat = document.getElementById('home-featured'); if (feat) fillCards(feat, { featured: 1 }, '이달의 추천 콘텐츠를 준비하고 있습니다.');
    var ev = document.getElementById('home-events'); if (ev) events(ev, 5);
    var st = document.getElementById('home-stats'); if (st) stats(st);
  }

  function events(el, size) {
    el.innerHTML = '<li class="sr-only">불러오는 중입니다</li>';
    MT.api.get('listEvents', { pageSize: size || 20 }).then(function (r) {
      if (!r.items.length) { el.innerHTML = '<li class="state-box" style="padding:24px"><p>예정된 행사·연수 일정이 없습니다.</p></li>'; return; }
      el.innerHTML = r.items.map(function (e) {
        var d = U.datePartsKST(e.startAt);
        var link = U.safeUrl(e.link);
        var title = link ? '<a href="' + U.esc(link) + '" target="_blank" rel="noopener noreferrer">' + U.esc(e.title) + '<span class="sr-only"> (새 창)</span></a>' : U.esc(e.title);
        return '<li class="event-item"><div class="event-date" aria-hidden="true"><span class="m">' + U.esc(d.month) + '월</span><span class="d">' + U.esc(d.day) + '</span></div>' +
          '<div class="event-body"><strong>' + (e.sample ? '<span class="badge sample">예시</span> ' : '') + title + '</strong>' +
          '<span><time datetime="' + U.esc(e.startAt) + '">' + U.date(e.startAt) + '</time>' + (e.endAt && e.endAt.slice(0, 10) !== e.startAt.slice(0, 10) ? ' ~ ' + U.date(e.endAt) : '') + ' · ' + U.esc(e.region || '') + (e.venue ? ' · ' + U.esc(e.venue) : '') + '</span>' +
          '<span>주최: ' + U.esc(e.organizer || '-') + '</span></div></li>';
      }).join('');
    }).catch(function (e) { el.innerHTML = '<li class="state-box error" style="padding:24px"><p>' + U.esc(e.message) + '</p></li>'; });
  }

  function stats(el) {
    MT.api.get('listStatistics').then(function (r) {
      if (!r.items.length) {
        el.innerHTML = '<div class="state-box"><span class="ico" aria-hidden="true">📊</span><strong>확인된 현황 자료를 준비하고 있습니다</strong><p>공식 기관이 발표한 자료의 출처와 기준일을 확인한 뒤 게시합니다. 확인되지 않은 숫자는 표시하지 않습니다.</p></div>';
        return;
      }
      el.innerHTML = '<div class="table-wrap"><table class="table"><caption>시·도별 수석교사 현황</caption><thead><tr><th scope="col">연도</th><th scope="col">지역</th><th scope="col">학교급</th><th scope="col">인원</th><th scope="col">출처·기준일</th></tr></thead><tbody>' +
        r.items.map(function (s) {
          var u = U.safeUrl(s.sourceUrl);
          return '<tr><td>' + U.esc(s.year) + '</td><td>' + U.esc(s.region) + '</td><td>' + U.esc(s.schoolLevel || '전체') + '</td><td>' + U.esc(s.count) + '명</td><td>' + (u ? '<a href="' + U.esc(u) + '" target="_blank" rel="noopener noreferrer">출처</a>' : '') + ' · ' + U.date(s.verifiedAt) + ' 확인</td></tr>';
        }).join('') + '</tbody></table></div>';
    }).catch(function (e) { U.error(el, e, function () { stats(el); }); });
  }

  /* =================== 섹션 목록 =================== */
  function sectionPage() {
    var key = document.body.getAttribute('data-section');
    var sec = TX.section(key);
    var form = document.getElementById('filter-form');
    var list = document.getElementById('list');
    var pager = document.getElementById('pager');
    var count = document.getElementById('result-count');
    var tabs = document.getElementById('cat-tabs');
    if (!sec || !form || !list) return;

    var state = Object.assign({ category: '', q: '', region: '', schoolLevel: '', subject: '', year: '', tag: '', sort: 'latest', page: '1' }, U.params());
    // 탭 (ARIA tabs 패턴: 좌우 방향키 이동)
    var cats = [{ id: '', name: '전체' }].concat(sec.cats);
    tabs.innerHTML = cats.map(function (c) {
      return '<button type="button" role="tab" class="cat-tab" data-cat="' + U.esc(c.id) + '" aria-selected="' + (state.category === c.id) + '" aria-controls="list" tabindex="' + (state.category === c.id ? 0 : -1) + '">' + U.esc(c.name) + '</button>';
    }).join('');
    var tabBtns = Array.prototype.slice.call(tabs.querySelectorAll('[role=tab]'));
    tabBtns.forEach(function (b, i) {
      b.addEventListener('click', function () { selectTab(b); });
      b.addEventListener('keydown', function (e) {
        var to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabBtns.length - 1 : null;
        if (to === null) return;
        e.preventDefault();
        var t = tabBtns[(to + tabBtns.length) % tabBtns.length]; t.focus(); selectTab(t);
      });
    });
    function selectTab(b) {
      tabBtns.forEach(function (x) { var on = x === b; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
      state.category = b.getAttribute('data-cat'); state.page = '1';
      b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      load();
    }

    // 필터 값 채우기
    function fillSelect(name, values) {
      var s = form.elements[name]; if (!s) return;
      values.forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v; s.appendChild(o); });
    }
    fillSelect('region', TX.REGIONS);
    fillSelect('schoolLevel', TX.SCHOOL_LEVELS);
    fillSelect('subject', TX.SUBJECTS);
    var y = new Date().getFullYear(), years = [];
    for (var i = y + 1; i >= 2008; i--) years.push(String(i));
    fillSelect('year', years);
    ['q', 'region', 'schoolLevel', 'subject', 'year'].forEach(function (k) { if (form.elements[k]) form.elements[k].value = state[k] || ''; });
    var sortSel = document.getElementById('sort');
    if (sortSel) { sortSel.value = state.sort; sortSel.addEventListener('change', function () { state.sort = sortSel.value; state.page = '1'; load(); }); }

    form.addEventListener('submit', function (e) { e.preventDefault(); readForm(); load(); });
    form.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT') { readForm(); load(); } });
    form.addEventListener('reset', function () { setTimeout(function () { state.tag = ''; readForm(); load(); }, 0); });
    function readForm() {
      ['q', 'region', 'schoolLevel', 'subject', 'year'].forEach(function (k) { if (form.elements[k]) state[k] = form.elements[k].value.trim(); });
      state.page = '1';
    }

    function syncUrl() {
      var p = new URLSearchParams();
      Object.keys(state).forEach(function (k) { var v = state[k]; if (v && !(k === 'page' && v === '1') && !(k === 'sort' && v === 'latest')) p.set(k, v); });
      var qs = p.toString();
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
    }

    var seq = 0;
    function load(scroll) {
      var my = ++seq;
      syncUrl();
      U.loading(list, 3);
      count.textContent = '불러오는 중…';
      var params = Object.assign({}, state, { section: key, pageSize: CFG.PAGE_SIZE });
      MT.api.get('listPosts', params).then(function (r) {
        if (my !== seq) return;
        list.removeAttribute('aria-busy');
        var filtered = state.q || state.region || state.schoolLevel || state.subject || state.year || state.tag;
        count.innerHTML = '총 <strong>' + r.total + '</strong>건' + (state.tag ? ' · 태그 <strong>#' + U.esc(state.tag) + '</strong>' : '');
        if (!r.items.length) {
          if (filtered || state.category) {
            U.empty(list, '조건에 맞는 자료가 없습니다', '검색어나 필터를 바꿔 보세요.', '<button type="button" class="btn btn-secondary btn-sm" data-reset>필터 초기화</button>');
            list.querySelector('[data-reset]').addEventListener('click', function () {
              form.reset();
              tabBtns[0].click();
            });
          } else U.empty(list, '준비 중입니다', '이 메뉴의 자료를 모으고 있습니다. 공식 자료와 검증된 사례부터 차례로 등록합니다.');
          pager.innerHTML = '';
          return;
        }
        list.innerHTML = r.items.map(U.card).join('');
        MT.pager(pager, { total: r.totalPages, current: r.page, onChange: function (n) { state.page = String(n); load(true); } });
        if (scroll) document.getElementById('archive').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }).catch(function (e) { if (my === seq) { count.textContent = ''; pager.innerHTML = ''; U.error(list, e, function () { load(); }); } });
    }
    load();

    var ev = document.getElementById('events-list'); if (ev) events(ev, 20);
    var st = document.getElementById('stats-root'); if (st) stats(st);
    var prof = document.getElementById('profiles-root'); if (prof) profiles(prof);
  }

  function profiles(el) {
    MT.api.get('listProfiles', { pageSize: 12 }).then(function (r) {
      if (!r.items.length) {
        el.innerHTML = '<div class="state-box"><span class="ico" aria-hidden="true">🙋</span><strong>공개 프로필을 준비하고 있습니다</strong><p>프로필은 수석교사 본인이 공개에 동의한 경우에만 게시합니다. 회원 승인과 동의 절차는 2단계에서 열립니다.</p></div>';
        return;
      }
      el.innerHTML = '<div class="card-grid">' + r.items.map(function (p, i) {
        return '<article class="post-card"><div class="card-band tone-' + TX.TONES[i % 4] + '" aria-hidden="true"></div><h3>' + U.esc(p.displayName) + '</h3><p class="summary">' + U.esc(p.bio || '') + '</p><div class="meta">' + [p.region, p.schoolLevel, p.subject, p.expertise].filter(Boolean).map(U.esc).join(' · ') + '</div></article>';
      }).join('') + '</div>';
    }).catch(function (e) { U.error(el, e, function () { profiles(el); }); });
  }

  /* =================== 상세 =================== */
  function postPage() {
    var root = document.getElementById('post-root');
    var id = U.params().id;
    if (!id) { U.empty(root, '자료를 찾을 수 없습니다', '주소가 올바른지 확인해 주세요.', '<a class="btn btn-secondary btn-sm" href="' + BASE + 'index.html">홈으로</a>'); return; }
    root.innerHTML = '<div class="detail-main"><div class="skeleton sk-title"></div><div class="skeleton sk-line" style="margin-top:16px"></div><div class="skeleton sk-line" style="margin-top:10px;width:60%"></div></div>';
    MT.api.get('getPost', { id: id }).then(function (r) { renderPost(root, r.post, r.related || []); })
      .catch(function (e) {
        if (e.code === 'NOT_FOUND') U.empty(root, '자료를 찾을 수 없습니다', '삭제되었거나 비공개로 전환된 자료일 수 있습니다.', '<a class="btn btn-secondary btn-sm" href="' + BASE + 'index.html">홈으로</a>');
        else U.error(root, e, postPage);
      });
  }

  function renderPost(root, p, related) {
    var sec = U.sectionOf(p.categoryId);
    var cat = TX.category(p.categoryId);
    document.title = p.title + ' | ' + (document.querySelector('[data-app-name]') ? document.querySelector('[data-app-name]').textContent : CFG.SITE_NAME);
    var md = document.querySelector('meta[name="description"]'); if (md && p.summary) md.setAttribute('content', p.summary);
    var bc = document.getElementById('post-breadcrumb');
    if (bc && sec) bc.innerHTML = '<li><a href="' + BASE + 'index.html">홈</a></li><li><a href="' + BASE + 'pages/' + sec.page + '">' + U.esc(sec.title) + '</a></li>' + (cat ? '<li><a href="' + BASE + 'pages/' + sec.page + '?category=' + encodeURIComponent(cat.id) + '#archive">' + U.esc(cat.name) + '</a></li>' : '') + '<li aria-current="page">' + U.esc(p.title) + '</li>';

    var r = p.resource || {};
    var rows = [];
    function row(k, v) { if (v) rows.push('<tr><th scope="row">' + k + '</th><td>' + v + '</td></tr>'); }
    row('작성자·발행기관', U.esc([p.authorName, r.sourceOrg].filter(Boolean).join(' / ')));
    row('발행일', p.publishedAt ? U.date(r.issuedAt || p.publishedAt) : '');
    row('적용 연도', U.esc(r.year));
    row('지역', U.esc(p.region));
    row('학교급', U.esc(p.schoolLevel));
    row('교과', U.esc(p.subject));
    var src = U.safeUrl(r.sourceUrl);
    row('출처', src ? '<a href="' + U.esc(src) + '" target="_blank" rel="noopener noreferrer">원문 보기<span class="sr-only"> (새 창)</span></a>' : '');
    row('이용 조건', U.esc(r.license));
    row('버전', U.esc([r.revision, r.status === 'superseded' ? '이전 버전(최신 자료가 따로 있습니다)' : (r.revision ? '최신' : '')].filter(Boolean).join(' · ')));
    row('최종 확인일', r.verifiedAt ? U.date(r.verifiedAt) : '');
    row('최종 수정', p.updatedAt ? U.date(p.updatedAt) : '');

    var attach = (p.attachments || []).map(function (a) {
      var u = U.safeUrl(a.url); if (!u) return '';
      return '<li><a href="' + U.esc(u) + '" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">📎</span>' + U.esc(a.name) + '<span class="sr-only"> 내려받기 (새 창)</span></a></li>';
    }).join('');
    var tags = (p.tags || []).map(function (t) {
      return '<li><a href="' + BASE + 'pages/' + (sec ? sec.page : 'search.html') + '?tag=' + encodeURIComponent(t) + '#archive">#' + U.esc(t) + '</a></li>';
    }).join('');

    root.innerHTML = '<div class="detail-layout"><article class="detail-main">' +
      '<header class="detail-head"><div class="card-top" style="display:flex;gap:6px;flex-wrap:wrap"><span class="badge cat">' + U.esc(cat ? cat.name : '') + '</span>' +
      (p.sample ? '<span class="badge sample">예시 자료</span>' : '') + (r.status === 'superseded' ? '<span class="badge old">이전 버전</span>' : '') + '</div>' +
      '<h1>' + U.esc(p.title) + '</h1></header>' +
      (p.sample ? '<div class="notice-bar" role="note" style="margin-bottom:16px"><span aria-hidden="true">📌</span><span>이 글은 화면 구성을 보여 주기 위한 <strong>예시</strong>입니다. 실제 실적이나 공식 자료가 아닙니다.</span></div>' : '') +
      (p.summary ? '<p class="detail-summary">' + U.esc(p.summary) + '</p>' : '') +
      '<div class="prose" style="margin-top:24px">' + U.markdown(p.body) + '</div>' +
      '</article><aside class="detail-side" aria-label="자료 정보">' +
      '<div class="table-wrap"><table class="table kv"><caption>자료 정보</caption><tbody>' + rows.join('') + '</tbody></table></div>' +
      (attach ? '<div class="info-card"><h3>첨부 파일</h3><ul class="attach-list">' + attach + '</ul></div>' : '') +
      (tags ? '<div class="info-card"><h3>태그</h3><ul class="tag-list">' + tags + '</ul></div>' : '') +
      '<button type="button" class="btn btn-secondary" data-share>🔗 주소 복사</button>' +
      '</aside></div>' +
      (related.length ? '<section class="section-tight" aria-labelledby="rel-h"><div class="section-head"><h2 id="rel-h" class="section-title">같은 분류의 자료</h2></div><div class="card-grid">' + related.slice(0, 3).map(U.card).join('') + '</div></section>' : '');

    root.querySelector('[data-share]').addEventListener('click', function () {
      var url = location.href;
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () {
        MT.toast('주소를 복사했습니다');
      }).catch(function () { MT.toast('주소를 복사하지 못했습니다. 주소창에서 직접 복사해 주세요.', { type: 'error' }); });
    });
  }

  /* =================== 통합 검색 =================== */
  function searchPage() {
    var form = document.getElementById('search-form'), list = document.getElementById('list'), pager = document.getElementById('pager'), count = document.getElementById('result-count');
    var state = Object.assign({ q: '', section: '', sort: 'latest', page: '1' }, U.params());
    var secSel = form.elements.section;
    TX.SECTIONS.forEach(function (s) { var o = document.createElement('option'); o.value = s.key; o.textContent = s.title; secSel.appendChild(o); });
    form.elements.q.value = state.q; secSel.value = state.section; form.elements.sort.value = state.sort;
    form.addEventListener('submit', function (e) { e.preventDefault(); state.q = form.elements.q.value.trim(); state.section = secSel.value; state.sort = form.elements.sort.value; state.page = '1'; run(); });
    form.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT') form.requestSubmit(); });
    function run() {
      var p = new URLSearchParams(); ['q', 'section', 'sort', 'page'].forEach(function (k) { if (state[k] && !(k === 'page' && state[k] === '1') && !(k === 'sort' && state[k] === 'latest')) p.set(k, state[k]); });
      history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : ''));
      if (!state.q) { count.textContent = ''; pager.innerHTML = ''; U.empty(list, '검색어를 입력해 주세요', '제목, 요약, 본문, 태그, 작성자·발행기관에서 찾습니다.'); return; }
      U.loading(list, 3);
      MT.api.get('search', { q: state.q, section: state.section, sort: state.sort, page: state.page, pageSize: CFG.PAGE_SIZE }).then(function (r) {
        list.removeAttribute('aria-busy');
        count.innerHTML = '‘<strong>' + U.esc(state.q) + '</strong>’ 검색 결과 <strong>' + r.total + '</strong>건';
        if (!r.items.length) { pager.innerHTML = ''; return U.empty(list, '검색 결과가 없습니다', '다른 낱말로 찾거나 메뉴 범위를 넓혀 보세요.'); }
        list.innerHTML = r.items.map(U.card).join('');
        MT.pager(pager, { total: r.totalPages, current: r.page, onChange: function (n) { state.page = String(n); run(); } });
      }).catch(function (e) { U.error(list, e, run); });
    }
    run();
  }

  /* =================== 시작 =================== */
  function faqs() {
    document.querySelectorAll('[data-faq]').forEach(function (box) {
      var items = [];
      box.querySelectorAll('dt').forEach(function (dt) { var dd = dt.nextElementSibling; items.push({ q: dt.textContent.trim(), a: dd ? dd.textContent.trim() : '' }); });
      if (items.length) MT.faq(box, items);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initHeader();
    initSettings();
    initSampleNotice();
    faqs();
    var page = document.body.getAttribute('data-page');
    if (page === 'home') home();
    else if (page === 'section') sectionPage();
    else if (page === 'post') postPage();
    else if (page === 'search') searchPage();
  });
})();
