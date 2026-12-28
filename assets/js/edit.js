/* =========================================================
   페이지 문구 편집 (edit.js)
   - 화면에 고정으로 들어 있는 제목·설명 글을 관리자가 연필(✏️)로 바로 고칩니다.
   - 고친 글은 Texts 시트에 저장되고 getSettings 응답(texts)으로 내려옵니다. 원문은 HTML에 그대로 남아 언제든 되돌릴 수 있습니다.
   - 각 글의 이름표(key)는 "페이지.원문해시" 입니다. 원문 자체가 바뀌면 옛 수정본은 적용되지 않습니다.
   - 서식은 **굵게**, [글자](주소), 줄바꿈만 허용하며 HTML은 모두 글자로 표시합니다.
   - 연필은 표시일 뿐이고, 저장 권한은 서버가 요청마다 확인합니다.
   ========================================================= */
(function () {
  'use strict';
  var MT = window.MT, U = MT.util, CACHE = 'mt_texts';
  var CAND = { H1: 1, H2: 1, H3: 1, P: 1, LI: 1, DT: 1, DD: 1, TD: 1, TH: 1, STRONG: 1, SPAN: 1, CAPTION: 1, A: 1 };
  var SKIP = '[data-when],[data-group],[data-optional],#archive,#member-root,#admin-root,#post-root,form,nav,.sr-only,.eyebrow,[aria-hidden="true"],[data-sample-notice],[data-app-name],[data-contact],.copyright,.footer-legal';
  var page = (location.pathname.split('/').pop() || 'index.html').replace('.html', '') || 'index';
  var blocks = [], faqs = [], texts = {};

  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
  // 화면의 글 → 편집용 글
  function toSource(el) {
    return Array.prototype.map.call(el.childNodes, function (n) {
      if (n.nodeType === 3) return n.nodeValue.replace(/\s+/g, ' ');
      if (n.nodeName === 'BR') return '\n';
      if (n.nodeType !== 1 || n.classList.contains('sr-only')) return '';
      if (n.nodeName === 'STRONG') return '**' + n.textContent + '**';
      if (n.nodeName === 'A') return '[' + toSource(n) + '](' + n.getAttribute('href') + ')';
      return n.textContent;
    }).join('').trim();
  }
  function toHtml(src) { return U.inline(src).replace(/\r?\n/g, '<br>'); }
  function isLeaf(el) {
    return CAND[el.nodeName] && el.textContent.trim() && Array.prototype.every.call(el.children, function (c) {
      return c.nodeName === 'STRONG' || c.nodeName === 'BR' || (c.nodeName === 'A' && !c.classList.contains('btn')) || c.classList.contains('sr-only');
    });
  }
  function collect(rootEl, scope, out, seen) {
    Array.prototype.forEach.call(rootEl.children, function (el) {
      if (el.matches(SKIP)) return;
      if (!isLeaf(el)) { collect(el, scope, out, seen); return; }
      var src = toSource(el), key = scope + '.' + hash(src);
      seen[key] = (seen[key] || 0) + 1;
      if (seen[key] > 1) key += '-' + seen[key];
      out.push({ el: el, key: key, src: src });
    });
  }
  function scan() {
    var seen = {};
    document.querySelectorAll('main > section, .site-footer').forEach(function (sec) {
      if (sec.matches(SKIP)) return;
      var foot = sec.classList.contains('site-footer'), items = [];
      collect(sec, foot ? 'footer' : page, items, foot ? {} : seen);
      if (items.length) blocks.push({ sec: sec, items: items });
    });
  }
  function apply(map) {
    texts = map || {};
    blocks.forEach(function (b) {
      b.items.forEach(function (it) {
        var v = Object.prototype.hasOwnProperty.call(texts, it.key) ? texts[it.key] : it.src;
        if (it.cur === undefined) it.cur = it.src;
        if (v === it.cur) return;
        it.cur = v; it.el.innerHTML = toHtml(v);
      });
    });
    drawFaq();
  }
  // FAQ 는 dt/dd 원문을 그대로 두고 펼침 목록으로 다시 그립니다.
  function drawFaq() {
    faqs.forEach(function (f) {
      var items = f.dts.map(function (dt, i) { return { q: dt.textContent.trim(), a: f.dds[i] ? f.dds[i].textContent.trim() : '' }; });
      var sig = JSON.stringify(items);
      if (sig === f.sig) return;
      f.sig = sig; MT.faq(f.box, items);
    });
  }
  function cached() { try { return JSON.parse(localStorage.getItem(CACHE) || '{}'); } catch (e) { return {}; } }
  function keep(map) { try { localStorage.setItem(CACHE, JSON.stringify(map)); } catch (e) { /* 저장소 사용 불가 */ } }

  /* ---------- 관리자 연필 ---------- */
  function adminToken() { try { return sessionStorage.getItem('mt_admin_session') || ''; } catch (e) { return ''; } }
  var LABEL = { H1: '큰 제목', H2: '제목', H3: '소제목', STRONG: '제목', DT: '질문', DD: '답변', A: '버튼 글자', SPAN: '짧은 글', TH: '표 항목', TD: '표 내용', CAPTION: '표 설명' };
  function openEditor(b) {
    var form = document.createElement('form');
    form.className = 'text-form'; form.noValidate = true;
    form.innerHTML = b.items.map(function (it, i) {
      var long = it.cur.length > 40 || /\n/.test(it.cur) || it.el.nodeName === 'DD' || it.el.nodeName === 'P' || it.el.nodeName === 'LI';
      var name = LABEL[it.el.nodeName] || '내용';
      return '<div class="field"><div class="text-head"><label for="tx-' + i + '">' + name + '</label><button type="button" class="link-btn" data-reset="' + i + '"' + (it.cur === it.src ? ' hidden' : '') + '>원래 글로</button></div>' +
        (long ? '<textarea class="textarea" id="tx-' + i + '" maxlength="3000" rows="' + Math.min(8, Math.max(2, Math.ceil(it.cur.length / 45))) + '">' + U.esc(it.cur) + '</textarea>' : '<input class="input" id="tx-' + i + '" maxlength="3000" value="' + U.esc(it.cur) + '">') + '</div>';
    }).join('') + '<p class="field-hint">**굵게**, [글자](주소) 서식을 쓸 수 있습니다. 비워서 저장하면 원래 글로 돌아갑니다.</p><p class="field-error" data-err role="alert"></p>';
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    form.querySelectorAll('[data-reset]').forEach(function (r) {
      r.addEventListener('click', function () { var i = +r.getAttribute('data-reset'); form.querySelector('#tx-' + i).value = b.items[i].src; r.hidden = true; });
    });
    MT.modal({ title: '문구 고치기', content: form, wide: true, actions: [
      { label: '취소', onClick: function (e, m) { m.close(); } },
      { label: '저장', className: 'btn-primary', onClick: function (e, m) {
        var out = {}, n = 0, btn = e.target;
        b.items.forEach(function (it, i) {
          var v = form.querySelector('#tx-' + i).value.replace(/\r\n?/g, '\n').trim();
          if (!v) v = it.src;
          if (v !== it.cur) { out[it.key] = v === it.src ? '' : v; n++; }
        });
        if (!n) { m.close(); return; }
        btn.disabled = true; btn.textContent = '저장 중';
        MT.api.post('updateTexts', { items: out }, adminToken()).then(function () {
          var next = Object.assign({}, texts);
          Object.keys(out).forEach(function (k) { if (out[k]) next[k] = out[k]; else delete next[k]; });
          MT.api.clearCache(); keep(next); apply(next); m.close(); MT.toast('저장했습니다');
        }).catch(function (x) {
          btn.disabled = false; btn.textContent = '저장';
          form.querySelector('[data-err]').textContent = x.code === 'UNAUTHENTICATED' ? '관리자 로그인이 끝났습니다. 입력한 내용을 복사해 두고 다시 로그인해 주세요.' : x.message;
        });
      } }] });
  }
  function pencils() {
    if (!adminToken() || !MT.api.isLive()) return;
    blocks.forEach(function (b) {
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'pencil'; btn.innerHTML = '<span aria-hidden="true">✏️</span>'; btn.title = '고치기';
      var h = b.items.filter(function (it) { return /^H[1-3]$/.test(it.el.nodeName); })[0];
      btn.setAttribute('aria-label', (h ? h.el.textContent.trim() : b.sec.classList.contains('site-footer') ? '바닥글' : '이 구역') + ' 고치기');
      btn.addEventListener('click', function () { openEditor(b); });
      b.sec.classList.add('has-pencil'); b.sec.appendChild(btn);
    });
  }

  MT.texts = {
    adminToken: adminToken,
    init: function () {
      scan();
      document.querySelectorAll('[data-faq]').forEach(function (box) {
        faqs.push({ box: box, dts: Array.prototype.slice.call(box.querySelectorAll('dt')), dds: Array.prototype.slice.call(box.querySelectorAll('dd')) });
      });
      apply(cached());
      pencils();
      if (MT.api.isLive()) MT.settings().then(function (s) { if (s && s.texts) { keep(s.texts); apply(s.texts); } });
    }
  };
})();
