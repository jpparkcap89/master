/* =========================================================
   Lucian UX/UI Prompt 이식 요소 스크립트 — MIT License (c) 2026 Seokwoooo
   https://github.com/Seokwoooo/lucian-uxui
   - #435 토스트 알림  → MT.toast(message, {type, undo})
   - #424 FAQ 아코디언 → MT.faq(container, [{q, a}])
   - #449 페이지 번호  → MT.pager(container, {total, current, onChange})
   - #372 경험치 레벨 업 → MT.grow (배움 성장 진행 표시: 씨앗→새싹→잎→나무)
       MT.grow.login(container, onSubmit) : 관리자 로그인 카드
       MT.grow.enter(...)                  : 저장된 로그인으로 관리자 화면에 들어올 때 차오르는 카드
       (자동) 첫 페이지 첫 접속 시 화면 가운데 성장 카드가 차오른 뒤 걷힘(탭마다 한 번)
       MT.grow.track(promise)              : 관리자 화면에서 데이터를 불러오는 동안 헤더 아래 작은 성장 막대
   - #461 탑승권 기울기 + #119 다층 그림자 → 카드에 마우스를 올리면 입체적으로 기울며 떠오름(자동 적용)
   원본 스크립트의 동작(스와이프 닫기, 펼침·일시정지, 키보드 이동, 굴러가는 번호)을 유지하고
   데모용 버튼·고정 데이터만 함수 인자로 바꿨습니다.
   ========================================================= */
(function () {
  'use strict';
  var MT = window.MT = window.MT || {};

  /* ---------- Lucian UX/UI Prompt #435 · 토스트 알림 ---------- */
  var toastApi = null;
  function initToasts() {
    var root = document.createElement('div');
    root.className = 'ux u435 mt-toasts';
    root.innerHTML = '<section class="u435-rg" aria-label="알림"></section>';
    document.body.appendChild(root);
    var rg = root.querySelector('.u435-rg');
    var rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var T = { undone: '되돌렸습니다', undo: '실행 취소', close: '알림 닫기' };
    var H = 56, GAP = 8, LIFE = 4500, MAX = 3;
    var toasts = [], open = false, paused = false;

    function layout() {
      var live = toasts.filter(function (t) { return !t.gone; }), n = live.length;
      live.forEach(function (t, k) {
        var i = n - 1 - k;
        var y = open ? -i * (H + GAP) : -i * 11, s = open ? 1 : 1 - i * 0.055;
        t.el.style.setProperty('--y', y + 'px');
        t.el.style.setProperty('--s', s.toFixed(3));
        t.el.style.setProperty('--o', i < MAX ? 1 : 0);
        t.el.style.zIndex = String(20 - i);
        t.el.classList.toggle('is-back', !open && i > 0);
      });
      rg.style.height = (open && n > 1 ? n * H + (n - 1) * GAP : H + 20) + 'px';
    }
    function timer(t) {
      clearTimeout(t.tm);
      t.t0 = Date.now();
      if (!paused) t.tm = setTimeout(function () { if (root.isConnected) dismiss(t); }, t.left);
    }
    function bar(t, ms) {
      var pb = t.el.querySelector('.u435-pb');
      pb.innerHTML = '<i style="animation-duration:' + ms + 'ms"></i>';
      t.left = ms;
      timer(t);
    }
    function make(message, opts) {
      opts = opts || {};
      var type = opts.type || 'success';
      var el = document.createElement('div');
      el.className = 'u435-t is-' + type;
      el.setAttribute('role', type === 'error' ? 'alert' : 'status');
      el.innerHTML = '<span class="u435-ic" aria-hidden="true"><span class="ok"><svg viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9"/></svg></span><span class="er"><svg viewBox="0 0 24 24"><path d="M12 7v6M12 17h.01"/></svg></span><span class="bk"><svg viewBox="0 0 24 24"><path d="M9 14 4.5 9.5 9 5"/><path d="M4.5 9.5h9a5.5 5.5 0 0 1 0 11H11"/></svg></span></span>' +
        '<span class="u435-tx"><b></b><b aria-hidden="true"></b></span>' + (opts.undo ? '<button type="button" class="u435-un"></button>' : '') + '<button type="button" class="u435-x"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><span class="u435-pb" aria-hidden="true"></span>';
      var bs = el.querySelectorAll('.u435-tx b');
      bs[0].textContent = message; bs[1].textContent = T.undone;
      el.querySelector('.u435-x').setAttribute('aria-label', T.close);
      var t = { el: el };
      el.querySelector('.u435-x').addEventListener('click', function () { dismiss(t); });
      var un = el.querySelector('.u435-un');
      if (un) {
        un.textContent = T.undo;
        un.addEventListener('click', function () {
          if (t.undone) return;
          t.undone = true;
          try { opts.undo(); } catch (e) { /* 호출자 처리 */ }
          el.classList.add('is-undo');
          bs[0].setAttribute('aria-hidden', 'true'); bs[1].removeAttribute('aria-hidden');
          el.querySelector('.u435-x').focus({ preventScroll: true });
          bar(t, 2000);
        });
      }
      swipe(t);
      toasts.push(t);
      if (!rm) {
        el.classList.add('is-in');
        el.style.setProperty('--y', '84px'); el.style.setProperty('--s', '.9'); el.style.setProperty('--o', '0');
        el.style.transition = 'none';
        rg.appendChild(el);
        void el.offsetWidth;
        el.style.transition = '';
      } else rg.appendChild(el);
      bar(t, opts.duration || (type === 'error' ? 6500 : LIFE));
      var live = toasts.filter(function (x) { return !x.gone; });
      if (live.length > MAX) dismiss(live[0], 0, true);
      layout();
      return t;
    }
    function dismiss(t, dir, quiet) {
      if (t.gone) return;
      t.gone = true;
      clearTimeout(t.tm);
      var el = t.el;
      if (el.contains(document.activeElement)) { var other = toasts.filter(function (x) { return !x.gone; }).pop(); if (other) other.el.querySelector('.u435-x').focus({ preventScroll: true }); else document.activeElement.blur(); }
      el.style.pointerEvents = 'none';
      var done = function () { el.remove(); var i = toasts.indexOf(t); if (i >= 0) toasts.splice(i, 1); };
      layout();
      if (rm || !el.animate) { done(); return; }
      var y = el.style.getPropertyValue('--y') || '0px', s = el.style.getPropertyValue('--s') || '1';
      if (dir) {
        var v = Math.max(1.2, Math.abs(t.v || 0)), dist = 380, dur = Math.max(160, Math.min(320, dist / v));
        el.classList.add('is-drag');
        el.animate([{ transform: 'translate3d(' + (t.dx || 0) + 'px,' + y + ',0) scale(' + s + ')', opacity: 1 }, { transform: 'translate3d(' + dir * dist + 'px,' + y + ',0) scale(' + s + ') rotate(' + dir * 6 + 'deg)', opacity: 0 }], { duration: dur, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }).onfinish = done;
      } else {
        el.animate([{ opacity: quiet ? 0 : 1 }, { transform: 'translate3d(0,calc(' + y + ' + 14px),0) scale(' + (s * 0.94) + ')', opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }).onfinish = done;
      }
    }
    function swipe(t) {
      var el = t.el, on = false, x0 = 0, last = [];
      el.addEventListener('pointerdown', function (e) {
        if (e.button !== 0 || e.target.closest('button') || t.gone) return;
        on = true; x0 = e.clientX; t.dx = 0; t.v = 0; last = [[e.clientX, e.timeStamp]];
        el.classList.add('is-drag');
        try { el.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
      });
      el.addEventListener('pointermove', function (e) {
        if (!on) return;
        t.dx = e.clientX - x0;
        last.push([e.clientX, e.timeStamp]);
        if (last.length > 5) last.shift();
        el.style.setProperty('--x', t.dx.toFixed(1) + 'px');
        el.style.opacity = String(Math.max(0.35, 1 - Math.abs(t.dx) / 320));
      });
      var end = function () {
        if (!on) return;
        on = false;
        var a = last[0], b = last[last.length - 1];
        t.v = b && a && b[1] > a[1] ? (b[0] - a[0]) / (b[1] - a[1]) : 0;
        el.style.opacity = '';
        if (Math.abs(t.dx) > 80 || Math.abs(t.v) > 0.6) { dismiss(t, (Math.abs(t.v) > 0.6 ? t.v : t.dx) > 0 ? 1 : -1); return; }
        el.classList.remove('is-drag');
        el.style.setProperty('--x', '0px');
        t.dx = 0;
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    }
    function setOpen(v) {
      if (open === v) return;
      open = v;
      paused = v;
      rg.classList.toggle('is-paused', v);
      toasts.forEach(function (t) {
        if (t.gone) return;
        if (v) { clearTimeout(t.tm); t.left = Math.max(500, t.left - (Date.now() - t.t0)); } else timer(t);
      });
      layout();
    }
    var leaveT = 0;
    rg.addEventListener('pointerover', function () { clearTimeout(leaveT); setOpen(true); });
    rg.addEventListener('pointerleave', function () { clearTimeout(leaveT); leaveT = setTimeout(function () { if (!rg.contains(document.activeElement)) setOpen(false); }, 120); });
    rg.addEventListener('focusin', function () { setOpen(true); });
    rg.addEventListener('focusout', function (e) { if (!rg.contains(e.relatedTarget)) setOpen(false); });
    rg.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var el = e.target.closest('.u435-t'), t = toasts.filter(function (x) { return x.el === el; })[0];
      if (t && !t.gone) { e.preventDefault(); e.stopPropagation(); dismiss(t); }
    });
    return { show: make };
  }
  MT.toast = function (message, opts) {
    if (!toastApi) toastApi = initToasts();
    return toastApi.show(String(message), opts);
  };

  /* ---------- Lucian UX/UI Prompt #424 · FAQ 아코디언 ---------- */
  MT.faq = function (container, items) {
    var root = document.createElement('div');
    root.className = 'ux u424 mt-faq';
    var ul = document.createElement('ul');
    ul.className = 'u424-ls';
    items.forEach(function (item) {
      var li = document.createElement('li');
      li.className = 'u424-it';
      li.innerHTML = '<button class="u424-q" type="button" aria-expanded="false"><span></span><i class="u424-pm" aria-hidden="true"></i></button><div class="u424-a" role="region"><div><p></p></div></div>';
      li.querySelector('.u424-q span').textContent = item.q;
      li.querySelector('.u424-a p').textContent = item.a;
      ul.appendChild(li);
    });
    root.appendChild(ul);
    container.innerHTML = '';
    container.appendChild(root);

    var its = Array.prototype.slice.call(root.querySelectorAll('.u424-it'));
    var qs = its.map(function (it) { return it.querySelector('.u424-q'); });
    var uid = 'u424-' + Math.random().toString(36).slice(2, 7);
    its.forEach(function (it, i) {
      var a = it.querySelector('.u424-a');
      qs[i].id = uid + '-q' + i; a.id = uid + '-a' + i;
      qs[i].setAttribute('aria-controls', a.id); a.setAttribute('aria-labelledby', qs[i].id);
      a.inert = true;
    });
    function toggle(i) {
      its.forEach(function (it, k) {
        var v = k === i && !it.classList.contains('open');
        it.classList.toggle('open', v);
        qs[k].setAttribute('aria-expanded', String(v));
        it.querySelector('.u424-a').inert = !v;
      });
    }
    qs.forEach(function (q, i) {
      q.addEventListener('click', function () { toggle(i); });
      q.addEventListener('keydown', function (e) {
        var n = qs.length, to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
        if (to === null) return;
        e.preventDefault(); qs[(to + n) % n].focus();
      });
    });
    return root;
  };

  /* ---------- Lucian UX/UI Prompt #449 · 페이지 번호 ---------- */
  MT.pager = function (container, opts) {
    var TOTAL = Math.max(1, opts.total | 0), cur = Math.min(Math.max(1, opts.current | 0), TOTAL);
    container.innerHTML = '';
    if (TOTAL <= 1) return null;
    var SLOTS = Math.min(7, TOTAL);
    var root = document.createElement('div');
    root.className = 'ux u449 mt-pager';
    root.innerHTML = '<nav class="u449-nav" aria-label="페이지 이동">' +
      '<button type="button" class="u449-ar u449-pv" aria-label="이전 페이지"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg></button>' +
      '<div class="u449-sl"><span class="u449-pill" aria-hidden="true"></span></div>' +
      '<button type="button" class="u449-ar u449-nx" aria-label="다음 페이지"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg></button>' +
      '</nav><p class="u449-live" role="status"></p>';
    container.appendChild(root);
    var T = { page: function (n) { return n + '페이지'; } };
    var sl = root.querySelector('.u449-sl'), pill = root.querySelector('.u449-pill'), pv = root.querySelector('.u449-pv'), nx = root.querySelector('.u449-nx'), live = root.querySelector('.u449-live');
    sl.style.setProperty('--slots', SLOTS);
    var slots = [];
    for (var k = 0; k < SLOTS; k++) { var b = document.createElement('button'); b.type = 'button'; b.className = 'u449-n'; b.innerHTML = '<span></span>'; sl.appendChild(b); slots.push(b); }
    function win(c) {
      if (TOTAL <= 7) { var a = []; for (var i = 1; i <= TOTAL; i++) a.push(i); return a; }
      if (c <= 4) return [1, 2, 3, 4, 5, '', TOTAL];
      if (c >= TOTAL - 3) return [1, '', TOTAL - 4, TOTAL - 3, TOTAL - 2, TOTAL - 1, TOTAL];
      return [1, '', c - 1, c, c + 1, '', TOTAL];
    }
    function render(back) {
      win(cur).forEach(function (v, k) {
        var b = slots[k], old = b.getAttribute('data-v');
        b.classList.toggle('is-dots', v === '');
        if (v === '') { b.setAttribute('aria-hidden', 'true'); b.tabIndex = -1; b.removeAttribute('aria-label'); }
        else { b.removeAttribute('aria-hidden'); b.tabIndex = 0; b.setAttribute('aria-label', T.page(v)); }
        if (v === cur) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
        if (old === String(v)) return;
        b.setAttribute('data-v', v);
        var txt = v === '' ? '…' : String(v);
        if (old === null) { b.firstChild.textContent = txt; return; }
        b.querySelectorAll('.is-out').forEach(function (s) { s.remove(); });
        var o = b.querySelector('span'), s = document.createElement('span');
        s.textContent = txt; s.className = 'is-in';
        b.classList.toggle('is-back', !!back);
        o.className = 'is-out'; b.appendChild(s);
        setTimeout(function () { if (o.isConnected) o.remove(); }, 320);
      });
      var at = win(cur).indexOf(cur);
      pill.style.setProperty('--x', (at * 34) + 'px');
      pv.disabled = cur === 1; nx.disabled = cur === TOTAL;
    }
    function go(n) {
      n = Math.max(1, Math.min(TOTAL, n));
      if (n === cur) return;
      var back = n < cur; cur = n;
      pill.classList.remove('is-sq'); void pill.offsetWidth; pill.classList.add('is-sq');
      render(back);
      live.textContent = T.page(cur);
      if (opts.onChange) opts.onChange(cur);
    }
    slots.forEach(function (b) { b.addEventListener('click', function () { var v = b.getAttribute('data-v'); if (v) go(+v); }); });
    pv.addEventListener('click', function () { go(cur - 1); });
    nx.addEventListener('click', function () { go(cur + 1); });
    render(false);
    return root;
  };

  /* ---------- Lucian UX/UI Prompt #372 · 차오르면 레벨 업하는 경험치 → 배움 성장 ---------- */
  // 원본: 막대가 반짝이며 차오르고, 가득 차면 레벨 숫자가 굴러 바뀌며 빛 고리·배너가 뜸.
  // 사이트: 진행률에 따라 성장 단계(씨앗→새싹→잎→나무)가 굴러 바뀌고, 완료되면 나무로 '레벨 업'.
  var STAGES = [['🌰', '씨앗'], ['🌱', '새싹'], ['🌿', '잎'], ['🌳', '나무']];
  var growRM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function stageOf(p) { return p >= 1 ? 3 : p >= 0.6 ? 2 : p >= 0.25 ? 1 : 0; }
  function growCore(root) {
    var bar = root.querySelector('.u372-bar'), fill = root.querySelector('.u372-fill'), ls = root.querySelector('.u372-ls'), em = root.querySelector('.u372-av em');
    STAGES.forEach(function (st) { var i = document.createElement('i'); i.textContent = st[1]; ls.appendChild(i); });
    var cur = -1, p = 0, trickle = 0;
    function stage(k, anim) {
      if (k === cur) return;
      cur = k;
      var h = (ls.firstChild && ls.firstChild.offsetHeight) || 34;
      ls.style.transition = anim ? '' : 'none';
      ls.style.transform = 'translateY(' + (-k * h) + 'px)';
      em.textContent = STAGES[k][0];
      if (anim) { root.classList.remove('is-stage'); void root.offsetWidth; root.classList.add('is-stage'); }
    }
    function set(v, anim) {
      p = Math.max(0, Math.min(1, v));
      fill.style.width = (p * 100) + '%';
      bar.setAttribute('aria-valuenow', Math.round(p * 100));
      if (anim) { root.classList.remove('is-gain'); void root.offsetWidth; root.classList.add('is-gain'); }
      stage(stageOf(p), anim !== false);
    }
    return {
      get p() { return p; },
      stop: function () { clearInterval(trickle); },
      reset: function () { clearInterval(trickle); root.classList.remove('is-full', 'is-up', 'is-fail'); fill.style.transition = 'none'; set(0, false); void fill.offsetWidth; fill.style.transition = ''; cur = -1; stage(0, false); },
      // 끝을 모르는 기다림: 90%를 향해 점점 느리게 차오름
      start: function () {
        clearInterval(trickle); root.classList.remove('is-fail');
        set(Math.max(p, 0.08), true);
        var n = 0;
        trickle = setInterval(function () { set(p + (0.9 - p) * 0.12, (++n % 4) === 0); }, 280);
      },
      // 완료: 가득 채운 뒤 나무로 레벨 업(빛 고리·배너)
      finish: function (cb) {
        clearInterval(trickle);
        set(1, true); root.classList.add('is-full');
        setTimeout(function () {
          root.classList.remove('is-full'); root.classList.add('is-up');
          setTimeout(function () { root.classList.remove('is-up'); if (cb) cb(); }, growRM ? 200 : 1100);
        }, growRM ? 0 : 450);
      },
      // 실패: 막대가 비워지고 카드가 고개를 저음
      fail: function () {
        clearInterval(trickle); set(0, false); root.classList.remove('is-fail'); void root.offsetWidth; root.classList.add('is-fail');
      }
    };
  }
  function growMarkup(title, sub, banner) {
    return '<div class="u372-pf"><div class="u372-av" aria-hidden="true"><em>🌰</em><span class="u372-ring"></span><span class="u372-ring"></span></div>' +
      '<div class="u372-nm"><b></b><span></span></div>' +
      '<div class="u372-lv"><small>성장 단계</small><span class="u372-lw"><span class="u372-ls"></span></span></div></div>' +
      '<div class="u372-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="u372-fill"></div></div>';
  }
  function fillText(root, title, sub) { root.querySelector('.u372-nm b').textContent = title; root.querySelector('.u372-nm span').textContent = sub; }

  var GROW_MIN_MS = 1400; // 응답이 빨라도 차오르는 모습이 보이도록 하는 최소 시간
  MT.grow = {};
  // 저장된 로그인으로 관리자 화면에 처음 들어올 때: 입력칸 없이 같은 카드가 차오른 뒤 관리 화면을 엽니다.
  // check() 는 Promise 를 돌려줍니다(성공: resolve, 실패: reject).
  MT.grow.enter = function (container, check, onDone, onFail) {
    var root = document.createElement('div');
    root.className = 'ux u372 mt-grow mt-grow-login mt-grow-enter';
    root.innerHTML = growMarkup() +
      '<div class="u372-nx"><span class="mtg-l">로그인 상태를 확인하며 자라는 중…</span><span class="mtg-r"></span></div>' +
      '<div class="u372-bn" aria-hidden="true">🌳 다시 오셨네요!</div>';
    fillText(root, '관리자 화면 여는 중', '선생님의 배움이 자라는 곳');
    root.querySelector('.u372-bar').setAttribute('aria-label', '로그인 확인 진행');
    root.setAttribute('role', 'status');
    container.appendChild(root);
    var g = growCore(root), R = root.querySelector('.mtg-r'), L = root.querySelector('.mtg-l'), t0 = Date.now();
    g.reset(); g.start();
    var watch = setInterval(function () { if (!root.isConnected) { clearInterval(watch); return; } R.textContent = Math.round(g.p * 100) + '%'; }, 200);
    Promise.resolve(check()).then(function (v) {
      setTimeout(function () {
        clearInterval(watch); R.textContent = '100%'; L.textContent = '나무로 자랐어요!';
        g.finish(function () { onDone(v); });
      }, Math.max(0, (growRM ? 0 : GROW_MIN_MS) - (Date.now() - t0)));
    }, function (e) { clearInterval(watch); g.fail(); setTimeout(function () { onFail(e); }, growRM ? 0 : 450); });
    return root;
  };
  // 관리자 로그인 카드. onSubmit(password) 는 Promise 를 돌려줍니다(성공: resolve, 실패: reject(Error)).
  MT.grow.login = function (container, onSubmit) {
    var root = document.createElement('div');
    root.className = 'ux u372 mt-grow mt-grow-login';
    root.innerHTML = growMarkup() +
      '<div class="u372-nx"><span class="mtg-l">비밀번호를 입력하면 성장이 시작돼요</span><span class="mtg-r"></span></div>' +
      '<div class="u372-bn" aria-hidden="true">🌳 환영합니다!</div>' +
      '<form class="u372-acts" novalidate><label class="sr-only" for="admin-pw">관리자 비밀번호</label>' +
      '<input id="admin-pw" type="password" autocomplete="current-password" maxlength="200" placeholder="관리자 비밀번호" required>' +
      '<button type="submit" class="u372-a">로그인</button></form>';
    fillText(root, '관리자 로그인', '선생님의 배움이 자라는 곳');
    root.querySelector('.u372-bar').setAttribute('aria-label', '로그인 진행');
    container.appendChild(root);
    var g = growCore(root), form = root.querySelector('form'), input = root.querySelector('input'), btn = root.querySelector('button');
    var L = root.querySelector('.mtg-l'), R = root.querySelector('.mtg-r');
    g.reset();
    var watch = setInterval(function () { if (!root.isConnected) { clearInterval(watch); return; } if (btn.disabled) R.textContent = Math.round(g.p * 100) + '%'; }, 200);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled) return;
      if (!input.value) { input.focus(); return; }
      btn.disabled = true; btn.textContent = '확인 중'; L.textContent = '비밀번호를 확인하며 자라는 중…';
      g.start();
      var t0 = Date.now();
      Promise.resolve(onSubmit(input.value)).then(function (done) {
        setTimeout(function () {
          L.textContent = '나무로 자랐어요! 관리 화면을 여는 중'; R.textContent = '100%';
          g.finish(done);
        }, Math.max(0, (growRM ? 0 : GROW_MIN_MS) - (Date.now() - t0)));
      }, function (err) {
        g.fail();
        btn.disabled = false; btn.textContent = '로그인'; R.textContent = '';
        L.textContent = '다시 씨앗부터 시작해요';
        input.select(); input.focus();
        if (MT.toast) MT.toast((err && err.message) || '로그인하지 못했습니다.', { type: 'error' });
      });
    });
    setTimeout(function () { input.focus(); }, 0);
    return root;
  };

  // 데이터를 불러오는 동안 헤더 아래 작은 성장 막대를 보여 줍니다(짧은 요청은 표시하지 않음).
  var mini = null, pending = 0, showT = 0, hideT = 0;
  function miniEl() {
    if (mini) return mini;
    var root = document.createElement('div');
    root.className = 'ux u372 mt-grow mt-grow-mini';
    root.setAttribute('role', 'status'); root.setAttribute('aria-live', 'polite');
    root.innerHTML = growMarkup();
    fillText(root, '배움이 자라는 중', '자료를 불러오고 있어요');
    root.querySelector('.u372-bar').setAttribute('aria-label', '자료 불러오기 진행');
    document.body.appendChild(root);
    mini = { root: root, g: growCore(root) };
    mini.g.reset();
    return mini;
  }
  MT.grow.suppress = 0;
  MT.grow.track = function (promise) {
    if (MT.grow.suppress || !document.body) return promise;
    pending++;
    clearTimeout(hideT);
    if (pending === 1 && !showT) {
      showT = setTimeout(function () {
        var m = miniEl();
        clearTimeout(hideT); m.g.reset(); m.root.classList.add('is-show'); m.g.start();
      }, 300);
    }
    function end() {
      pending = Math.max(0, pending - 1);
      if (pending) return;
      clearTimeout(showT); showT = 0;
      if (!mini || !mini.root.classList.contains('is-show')) return;
      mini.g.finish(function () {
        hideT = setTimeout(function () { if (!pending) mini.root.classList.remove('is-show'); }, 150);
      });
    }
    promise.then(end, end);
    return promise;
  };

  /* ---------- Lucian UX/UI Prompt #461 · 커서 따라 기우는 카드 (+ #119 다층 그림자) ---------- */
  // 원본 #461은 스프링 계산으로 탑승권을 기울입니다. 사이트에서는 같은 각도 공식(세로 ±9°, 가로 ±12°)을
  // CSS 변수로 넘기고 되돌아오는 탄성은 CSS 스프링 곡선으로 처리합니다. 넓은 카드는 각도를 줄입니다.
  var TILT_SEL = '.state-box, .stat-tile, .value-tile, .quick-card, .post-card, .info-card, .event-item, .panel, .glass, .region-grid li, .steps li, .cta-band, .u372.mt-grow-login';
  // 입력 양식·표·편집기가 든 카드는 글을 쓰거나 고를 때 흔들리지 않도록 기울이지 않습니다.
  function tiltable(el) { return el && !el.querySelector('form:not(.u372-acts), table, textarea, input:not(.u372-acts input), select'); }
  if (window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) {
    var tiltCur = null;
    function untilt(el) { if (!el) return; el.classList.remove('is-tilt'); el.style.setProperty('--trx', '0deg'); el.style.setProperty('--try', '0deg'); el.style.setProperty('--hot', '0'); }
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      var el = e.target.closest && e.target.closest(TILT_SEL);
      if (el && !tiltable(el)) el = null;
      if (el !== tiltCur) { untilt(tiltCur); tiltCur = el; }
      if (!el) return;
      if (!el.classList.contains('mt-tilt')) el.classList.add('mt-tilt');
      var r = el.getBoundingClientRect();
      if (!r.width) return;
      var x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
      var y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
      var k = Math.min(1, 360 / r.width); // 넓을수록 덜 기울임
      el.classList.add('is-tilt');
      el.style.setProperty('--trx', (-y * 9 * Math.max(k, 0.35)).toFixed(2) + 'deg');
      el.style.setProperty('--try', (x * 12 * k).toFixed(2) + 'deg');
      el.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
      el.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      el.style.setProperty('--hot', '1');
    }, { passive: true });
    document.addEventListener('pointerleave', function () { untilt(tiltCur); tiltCur = null; });
    window.addEventListener('blur', function () { untilt(tiltCur); tiltCur = null; });
  }

  /* ---------- #372 성장 카드 · 첫 페이지 첫 접속 ---------- */
  // 홈에 처음 들어오면(탭마다 한 번) 화면 가운데 성장 카드가 홈 자료를 받는 동안 씨앗→나무로 차오르고,
  // '레벨 업' 뒤 걷힙니다. 누르거나 Esc 로 바로 건너뛸 수 있고, 아무리 늦어도 6초 뒤에는 걷힙니다.
  (function intro() {
    var KEY = 'mt_intro_seen';
    if (!document.body || document.body.getAttribute('data-page') !== 'home') return;
    try { if (sessionStorage.getItem(KEY)) return; sessionStorage.setItem(KEY, '1'); } catch (e) { /* 저장소 없음: 매번 보여 줌 */ }
    var wrap = document.createElement('div');
    wrap.className = 'mt-intro';
    wrap.innerHTML = '<div class="ux u372 mt-grow mt-grow-login mt-grow-enter" role="status" aria-live="polite">' + growMarkup() +
      '<div class="u372-nx"><span class="mtg-l">배움이 자라는 중…</span><span class="mtg-r"></span></div>' +
      '<div class="u372-bn" aria-hidden="true">🌳 어서 오세요!</div></div>' +
      '<button type="button" class="mt-intro-skip">건너뛰기</button>';
    var card = wrap.firstChild;
    fillText(card, '대한민국 수석교사', '교사 곁에 수석교사가 있습니다');
    card.querySelector('.u372-bar').setAttribute('aria-label', '첫 화면 준비 진행');
    document.body.appendChild(wrap);
    var g = growCore(card), R = card.querySelector('.mtg-r'), L = card.querySelector('.mtg-l');
    var t0 = Date.now(), pendingI = 0, closed = false, finishing = false, MIN = growRM ? 300 : 1600;
    g.reset(); g.start();
    var watch = setInterval(function () { R.textContent = Math.round(g.p * 100) + '%'; tryEnd(); }, 200);
    var cap = setTimeout(function () { finish(); }, 6000);
    function tryEnd() { if (!pendingI && Date.now() - t0 >= MIN) finish(); }
    function finish() {
      if (finishing) return; finishing = true;
      clearInterval(watch); clearTimeout(cap);
      R.textContent = '100%'; L.textContent = '나무로 자랐어요!';
      g.finish(close);
    }
    function close() {
      if (closed) return; closed = true;
      g.stop(); clearInterval(watch); clearTimeout(cap); MT.grow.introTrack = null;
      wrap.classList.add('is-out');
      setTimeout(function () { wrap.remove(); }, growRM ? 0 : 500);
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    wrap.querySelector('.mt-intro-skip').addEventListener('click', close);
    // api.js 가 홈 자료 조회를 여기에 알려 줍니다
    MT.grow.introTrack = function (p) {
      pendingI++;
      function done() { pendingI = Math.max(0, pendingI - 1); }
      p.then(done, done);
      return p;
    };
  })();
})();
