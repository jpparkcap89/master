/* =========================================================
   회원 (member.js) — pages/member.html(로그인·내 정보), pages/join.html(회원가입)
   - 본인 확인은 Google 로그인으로만 합니다(비밀번호를 받거나 보관하지 않음).
   - 신청서를 내기 전에는 서버에 아무것도 저장되지 않습니다.
   - 권한은 화면이 아니라 서버가 요청마다 확인합니다.
   ========================================================= */
(function () {
  'use strict';
  var TX = window.MT_TAXONOMY, MT = window.MT, U = MT.util, S = MT.session;
  var POSITIONS = ['수석교사', '교사', '교(원)장·교(원)감', '교육전문직', '기타'];
  var root, join;

  function card(html) {
    root.innerHTML = '<div class="member-card">' + html + '</div>';
    return root.firstChild;
  }
  function options(list, sel, empty) {
    return '<option value="">' + empty + '</option>' + list.map(function (v) { return '<option' + (v === sel ? ' selected' : '') + '>' + U.esc(v) + '</option>'; }).join('');
  }

  /* ---------- Google 로그인 ---------- */
  function renderEntry(msg) {
    var c = card('<h2>' + (join ? 'Google 계정으로 시작하기' : '회원 로그인') + '</h2>' +
      '<p>' + (join ? '학교나 개인 Google 계정으로 본인을 확인한 뒤 신청서를 작성합니다.' : '가입할 때 사용한 Google 계정으로 로그인해 주세요.') + '</p>' +
      (msg ? '<p class="field-error" role="alert">' + U.esc(msg) + '</p>' : '') +
      '<div class="member-gsi" data-gsi></div>' +
      '<p class="member-alt">' + (join ? '이미 회원이신가요? <a href="member.html">로그인</a>' : '아직 회원이 아니신가요? <a href="join.html">회원가입</a>') + '</p>' +
      (join ? '' : '<p class="member-alt"><a href="admin.html">관리자 로그인</a></p>'));
    var box = c.querySelector('[data-gsi]');
    MT.settings().then(function (s) {
      var id = window.MT_CONFIG.GOOGLE_CLIENT_ID || (s && s.googleClientId);
      if (!id) { box.innerHTML = '<div class="notice-bar info"><span>회원 ' + (join ? '가입' : '로그인') + ' 기능을 준비하고 있습니다. 곧 이용하실 수 있습니다.</span></div>'; return; }
      return MT.loadGsi().then(function () {
        google.accounts.id.initialize({ client_id: id, callback: onCredential, auto_select: false, ux_mode: 'popup' });
        google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', text: join ? 'signup_with' : 'signin_with', locale: 'ko', shape: 'pill', width: 280 });
      });
    }).catch(function () { box.innerHTML = '<p class="field-error">Google 로그인을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.</p>'; });
  }
  function onCredential(resp) {
    var bar = MT.fillBar(root, '계정을 확인하는 중');
    MT.api.post('memberLogin', {}, resp.credential).then(function (r) {
      bar.done(function () {
        if (!r.registered) { renderForm(r, resp.credential); return; }
        S.set(r); entered(r.user);
      });
    }).catch(function (e) { bar.reset(); renderEntry(e.message); });
  }
  // 회원 전용 글에서 넘어왔으면 그 글로 돌아갑니다(우리 사이트의 글 주소만 허용).
  function entered(user) {
    var next = U.params().next || '';
    if (user.status === 'active' && /^post\.html\?id=[\w-]+$/.test(next)) { location.href = next; return; }
    renderMe(user);
  }

  /* ---------- 가입 신청서 · 내 정보 수정 ---------- */
  function renderForm(v, credential) {
    var edit = !credential;
    var c = card('<h2>' + (edit ? '내 정보 수정' : '가입 신청서') + '</h2><p>' + U.esc(v.email) + '</p><form novalidate><div class="form-grid">' +
      '<div class="field"><label for="mb-name">이름 *</label><input class="input" id="mb-name" name="displayName" maxlength="60" autocomplete="name" required value="' + U.esc(v.displayName || v.name) + '"></div>' +
      '<div class="field"><label for="mb-pos">직위 *</label><select class="select" id="mb-pos" name="position" required>' + options(POSITIONS, v.position, '선택') + '</select></div>' +
      '<div class="field full"><label for="mb-school">소속 학교(기관) *</label><input class="input" id="mb-school" name="school" maxlength="80" autocomplete="organization" required value="' + U.esc(v.school) + '"></div>' +
      '<div class="field"><label for="mb-region">지역 *</label><select class="select" id="mb-region" name="region" required>' + options(TX.REGIONS.filter(function (r) { return r !== '전국'; }), v.region, '선택') + '</select></div>' +
      '<div class="field"><label for="mb-level">학교급 *</label><select class="select" id="mb-level" name="schoolLevel" required>' + options(TX.SCHOOL_LEVELS, v.schoolLevel, '선택') + '</select></div>' +
      '<div class="field full"><label for="mb-subject">교과 (선택)</label><select class="select" id="mb-subject" name="subject">' + options(['초등'].concat(TX.SUBJECTS), v.subject, '선택 안 함') + '</select></div>' +
      (edit ? '' : '<div class="full member-consent"><strong>개인정보 수집·이용 안내</strong><ul><li>항목: Google 계정 식별자, 이메일, 이름, 직위, 소속, 지역, 학교급, 교과(선택)</li><li>목적: 회원 확인과 승인, 회원 전용 자료 제공</li><li>보유 기간: 탈퇴할 때까지(탈퇴하면 바로 삭제)</li><li>동의하지 않을 수 있으며, 이 경우 가입할 수 없습니다. 공개 자료는 가입 없이 볼 수 있습니다.</li></ul>' +
        '<label><input type="checkbox" name="consent"><span>위 내용과 <a href="privacy.html" target="_blank" rel="noopener">개인정보처리방침</a>에 동의합니다. (필수)</span></label></div>') +
      '<p class="field-error full" data-err role="alert"></p></div>' +
      '<div class="member-actions"><button type="button" class="btn btn-ghost" data-cancel>취소</button><button type="submit" class="btn btn-primary">' + (edit ? '저장' : '가입 신청') + '</button></div></form>');
    var f = c.querySelector('form'), err = c.querySelector('[data-err]'), btn = c.querySelector('[type=submit]');
    c.querySelector('[data-cancel]').addEventListener('click', function () { if (edit) renderMe(v); else renderEntry(); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      err.textContent = '';
      var el = f.elements, d = {};
      var need = [['displayName', '이름을'], ['position', '직위를'], ['school', '소속 학교(기관)를'], ['region', '지역을'], ['schoolLevel', '학교급을']];
      ['displayName', 'position', 'school', 'region', 'schoolLevel', 'subject'].forEach(function (k) { d[k] = el[k].value.trim(); });
      for (var i = 0; i < need.length; i++) if (!d[need[i][0]]) { err.textContent = need[i][1] + ' 입력해 주세요.'; el[need[i][0]].focus(); return; }
      if (!edit) { if (!el.consent.checked) { err.textContent = '개인정보 수집·이용에 동의해 주세요.'; el.consent.focus(); return; } d.consent = true; }
      btn.disabled = true; btn.textContent = edit ? '저장 중' : '신청 중';
      var req = edit ? MT.api.post('updateMe', d, S.token()) : MT.api.post('register', d, credential);
      req.then(function (r) {
        if (edit) { S.user(r); MT.toast('저장했습니다'); renderMe(r); }
        else { S.set(r); renderMe(r.user); }
      }).catch(function (x) { btn.disabled = false; btn.textContent = edit ? '저장' : '가입 신청'; err.textContent = x.message; });
    });
    window.scrollTo({ top: 0 });
    f.elements.displayName.focus({ preventScroll: true });
  }

  /* ---------- 내 정보 ---------- */
  function renderMe(u) {
    var pending = u.status === 'pending', off = u.status === 'suspended', staff = u.status === 'active' && (u.role === 'editor' || u.role === 'super_admin');
    var steps = document.querySelector('[data-join-steps]'); if (steps) steps.hidden = true;
    var rows = [['이메일', u.email], ['직위', u.position], ['소속', u.school], ['지역', u.region], ['학교급', u.schoolLevel], ['교과', u.subject]].filter(function (r) { return r[1]; });
    var c = card('<h2>' + (pending ? '가입 신청을 받았습니다' : off ? '이용이 정지된 계정입니다' : U.esc(u.displayName) + ' 선생님, 반갑습니다') + '</h2>' +
      '<p>' + (pending ? '관리자가 확인하고 승인하면 회원 전용 자료를 볼 수 있습니다. 승인 여부는 이 화면에서 확인해 주세요.' : off ? '자세한 내용은 운영자에게 문의해 주세요.' : '회원 전용 자료를 모두 볼 수 있습니다.') + '</p>' +
      '<div class="table-wrap"><table class="table kv"><caption class="sr-only">내 정보</caption><tbody>' + rows.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td>' + U.esc(r[1]) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="member-actions">' + (staff ? '<button type="button" class="btn btn-primary" data-admin>관리 화면 열기</button>' : '') +
      (off ? '' : '<button type="button" class="btn btn-secondary" data-edit>정보 수정</button>') + '<button type="button" class="btn btn-ghost" data-logout>로그아웃</button></div>' +
      (off || u.role === 'super_admin' ? '' : '<p class="member-alt"><button type="button" class="link-btn" data-withdraw>' + (pending ? '가입 신청 취소' : '회원 탈퇴') + '</button></p>'));
    function on(sel, fn) { var b = c.querySelector(sel); if (b) b.addEventListener('click', fn); }
    on('[data-edit]', function () { renderForm(u); });
    on('[data-admin]', function () { try { sessionStorage.setItem('mt_admin_session', S.token()); } catch (e) { /* 저장소 사용 불가 */ } location.href = 'admin.html'; });
    on('[data-logout]', function () { MT.api.post('logout', {}, S.token()).catch(function () {}); leave('로그아웃했습니다'); });
    on('[data-withdraw]', function () {
      MT.confirm(pending ? '가입 신청 취소' : '회원 탈퇴', '저장된 회원 정보를 바로 삭제합니다. 되돌릴 수 없으며, 다시 이용하려면 새로 가입해야 합니다.', pending ? '신청 취소' : '탈퇴', true).then(function (ok) {
        if (!ok) return;
        MT.api.post('withdraw', {}, S.token()).then(function () { leave('회원 정보를 삭제했습니다'); }).catch(function (e) { MT.toast(e.message, { type: 'error' }); });
      });
    });
  }
  function leave(msg) { S.clear(); if (window.google && google.accounts) google.accounts.id.disableAutoSelect(); MT.toast(msg); renderEntry(); }

  document.addEventListener('DOMContentLoaded', function () {
    root = document.getElementById('member-root');
    if (!root) return;
    join = document.body.getAttribute('data-mode') === 'join';
    if (!S.token()) { renderEntry(); return; }
    // 승인 결과가 바로 보이도록 들어올 때마다 서버에서 최신 상태를 받습니다.
    var bar = MT.fillBar(root, '회원 정보를 확인하는 중');
    MT.api.post('me', {}, S.token()).then(function (u) { bar.done(function () { S.user(u); entered(u); }); })
      .catch(function (e) {
        bar.reset();
        if (e.code === 'UNAUTHENTICATED' || e.code === 'NOT_REGISTERED') { S.clear(); renderEntry(); }
        else U.error(root, e, function () { location.reload(); });
      });
  });
})();
