/* =========================================================
   Lucian UX/UI Prompt 이식 요소 스크립트 — MIT License (c) 2026 Seokwoooo
   https://github.com/Seokwoooo/lucian-uxui
   - #435 토스트 알림  → MT.toast(message, {type, undo})
   - #424 FAQ 아코디언 → MT.faq(container, [{q, a}])
   - #449 페이지 번호  → MT.pager(container, {total, current, onChange})
   - #403 이메일 로그인 폼 → MT.login(container, onSubmit) : 관리자 로그인 카드
       MT.fill(el)       : 끝을 모르는 기다림을 막대 하나로 부드럽게 채움 → {done(cb), reset()}
       MT.fillBar(el, 문구) : 화면 가운데 채움 막대(0.25초 안에 끝나면 보이지 않음)
   - #216 차례로 올라오는 첫 화면 + #251 차례로 떠오르는 카드 → 홈 등장(CSS: lucian.css, 시작 조건: index.html 머리 스크립트)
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

  /* ---------- 채움 막대 ---------- */
  // 92% 를 향해 점점 느리게 차오르다가, 준비가 끝나면 남은 만큼 채우고 콜백을 부릅니다. el 의 --p(0~1) 만 바꿉니다.
  MT.fill = function (el) {
    var p = 0, raf = 0, last = 0;
    function put(v) { p = v; el.style.setProperty('--p', v.toFixed(4)); }
    function tick(t) {
      if (last) put(p + (0.92 - p) * (1 - Math.exp(-(t - last) / 1500)));
      last = t; raf = requestAnimationFrame(tick);
    }
    put(0); raf = requestAnimationFrame(tick);
    return {
      reset: function () { cancelAnimationFrame(raf); put(0); },
      done: function (cb) {
        cancelAnimationFrame(raf);
        var from = p, t0 = performance.now(), D = 260;
        setTimeout(cb, D + 60); // 탭이 가려져 있어도 다음 단계로 넘어가도록 타이머로 부릅니다
        (function end(t) { var k = Math.min(1, Math.max(0, (t - t0) / D)); put(from + (1 - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(end); })(t0);
      }
    };
  };
  MT.fillBar = function (container, text) {
    container.innerHTML = '<div class="mt-wait" role="status"><span class="mt-bar" aria-hidden="true"><i></i></span><span></span></div>';
    container.querySelector('.mt-wait > span:last-child').textContent = text;
    return MT.fill(container.querySelector('.mt-bar'));
  };

  /* ---------- Lucian UX/UI Prompt #403 · 이메일 로그인 폼 → 관리자 로그인 ---------- */
  // 라벨이 떠오르고 눈 아이콘이 깜빡이는 원본 동작을 유지합니다. 로그인을 누르면 버튼이 왼쪽부터 차오르고,
  // 관리 화면의 자료까지 준비되면 체크로 바뀐 뒤 완성된 화면을 한 번에 엽니다. 틀리면 칸이 흔들리고 빨간 밑줄이 그어집니다.
  // 기다리는 시간은 일부러 늘리지 않습니다. onSubmit(password) 는 Promise(성공: 다음 동작 함수, 실패: Error).
  MT.login = function (container, onSubmit) {
    var root = document.createElement('div');
    root.className = 'ux u403 mt-login';
    root.innerHTML = '<form class="u403-form" novalidate><h2>관리자 로그인</h2>' +
      '<div class="u403-f u403-pw"><input class="u403-in" id="admin-pw" type="password" autocomplete="current-password" maxlength="200" aria-describedby="admin-pw-msg" required><label for="admin-pw">비밀번호</label>' +
      '<button type="button" class="u403-eye" aria-label="비밀번호 보기" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><g class="lid"><path d="M2 10s3-5.2 8-5.2S18 10 18 10s-3 5.2-8 5.2S2 10 2 10z"/><circle cx="10" cy="10" r="2.4"/></g><g class="lash"><path d="M3 10.4c2 2.4 4.4 3.4 7 3.4s5-1 7-3.4M6 13l-1 1.6M10 14v1.8M14 13l1 1.6"/></g></svg></button></div>' +
      '<p class="u403-msg" id="admin-pw-msg" aria-live="polite"></p>' +
      '<button type="submit" class="u403-go"><i aria-hidden="true"></i><span>로그인</span><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M5.5 11.5l4 4L17 7.5"/></svg></button></form><p class="u403-live" role="status"></p>';
    container.appendChild(root);
    var rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var form = root.querySelector('form'), f = root.querySelector('.u403-f'), pw = root.querySelector('.u403-in'), eye = root.querySelector('.u403-eye');
    var go = root.querySelector('.u403-go'), label = go.querySelector('span'), msg = root.querySelector('.u403-msg'), live = root.querySelector('.u403-live'), busy = false, fill = null;
    function sync() { f.classList.toggle('is-up', f.classList.contains('is-f') || !!pw.value); }
    pw.addEventListener('focus', function () { f.classList.add('is-f'); sync(); });
    pw.addEventListener('blur', function () { f.classList.remove('is-f'); sync(); });
    pw.addEventListener('input', function () { f.classList.remove('is-err'); msg.classList.remove('is-on'); pw.removeAttribute('aria-invalid'); sync(); });
    eye.addEventListener('click', function () {
      var show = eye.getAttribute('aria-pressed') !== 'true';
      eye.setAttribute('aria-pressed', String(show)); pw.type = show ? 'text' : 'password';
    });
    function fail(text) {
      busy = false; if (fill) fill.reset();
      go.classList.remove('is-busy'); label.textContent = '로그인'; live.textContent = ''; pw.readOnly = false;
      f.classList.remove('is-shake'); void f.offsetWidth; f.classList.add('is-err', 'is-shake');
      pw.setAttribute('aria-invalid', 'true'); msg.textContent = text; msg.classList.add('is-on');
      pw.focus({ preventScroll: true }); pw.select();
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      if (!pw.value) { fail('비밀번호를 입력해 주세요.'); return; }
      busy = true; pw.readOnly = true; f.classList.remove('is-f'); sync();
      go.classList.add('is-busy'); label.textContent = '여는 중'; live.textContent = '확인하는 중입니다'; fill = MT.fill(go);
      Promise.resolve(onSubmit(pw.value)).then(function (done) {
        fill.done(function () {
          go.classList.remove('is-busy'); go.classList.add('is-ok'); go.style.setProperty('--p', 0); live.textContent = '로그인했습니다';
          setTimeout(function () { root.classList.add('is-leave'); }, rm ? 0 : 520);
          setTimeout(done, rm ? 0 : 700);
        });
      }, function (er) { fail((er && er.message) || '로그인하지 못했습니다.'); });
    });
    setTimeout(function () { pw.focus({ preventScroll: true }); }, 0);
    return root;
  };

  /* ---------- Lucian UX/UI Prompt #461 · 커서 따라 기우는 카드 (+ #119 다층 그림자) ---------- */
  // 원본 #461은 스프링 계산으로 탑승권을 기울입니다. 사이트에서는 같은 각도 공식(세로 ±9°, 가로 ±12°)을
  // CSS 변수로 넘기고 되돌아오는 탄성은 CSS 스프링 곡선으로 처리합니다. 넓은 카드는 각도를 줄입니다.
  var TILT_SEL = '.state-box, .stat-tile, .value-tile, .quick-card, .post-card, .info-card, .event-item, .panel, .glass, .region-grid li, .steps li, .cta-band';
  // 입력 양식·표·편집기가 든 카드는 글을 쓰거나 고를 때 흔들리지 않도록 기울이지 않습니다.
  function tiltable(el) { return el && !el.querySelector('form, table, textarea, input, select'); }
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
})();
