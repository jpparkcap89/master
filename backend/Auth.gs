/**
 * 인증·권한 (Auth.gs)
 * - Google ID 토큰을 Google tokeninfo 엔드포인트로 검증합니다(서명·만료는 Google이 확인).
 *   여기서 대상(aud)=GOOGLE_CLIENT_ID, 발급자(iss), 만료(exp), 이메일 검증 여부를 다시 확인합니다.
 * - 이메일 도메인만으로 수석교사 자격이나 관리 권한을 주지 않습니다.
 *   회원은 Google 계정으로 본인 확인 → 가입 신청서 제출(register) → member / pending → 총괄 관리자 승인 순서로 등록됩니다.
 *   신청서를 내지 않은 계정의 정보는 시트에 저장하지 않습니다.
 * - 회원 로그인(memberLogin)은 Google ID 토큰을 서버 세션(최대 6시간)으로 바꿔 줍니다. 승인·정지 여부는 요청마다 시트에서 다시 확인합니다.
 * - SUPER_ADMIN_EMAILS 에 있는 이메일(검증된 이메일만)은 총괄 관리자로 지정됩니다.
 * - 비밀번호 로그인: Settings 시트의 key=adminPassword 값과 같으면 총괄 관리자 세션을 발급합니다.
 *   세션 토큰은 서버 캐시에만 기록되며(최대 6시간), 비밀번호는 응답이나 공개 설정에 절대 포함되지 않습니다.
 *   연속 실패가 많으면 잠시 로그인을 막습니다.
 */

var ROLE_LEVEL = { member: 1, editor: 2, super_admin: 3 };
var ROLES = Object.keys(ROLE_LEVEL);
var USER_STATUSES = ['pending', 'active', 'suspended'];

function authenticate_(idToken) {
  idToken = String(idToken || '');
  if (!idToken) throw err_('UNAUTHENTICATED', '로그인이 필요합니다.');
  if (idToken.length > 4096) throw err_('UNAUTHENTICATED', '로그인 정보가 올바르지 않습니다.');
  if (idToken.indexOf(SESSION_PREFIX) === 0) return sessionUser_(idToken);
  var user = memberByClaims_(verifyIdToken_(idToken));
  if (!user) throw err_('NOT_REGISTERED', '아직 회원이 아닙니다. 회원가입을 먼저 해 주세요.');
  return user;
}

function verifyIdToken_(idToken) {
  var clientId = prop_('GOOGLE_CLIENT_ID');
  if (!clientId) throw err_('NOT_CONFIGURED', '서버 로그인 설정(GOOGLE_CLIENT_ID)이 아직 없습니다. 운영자에게 문의해 주세요.');
  var cache = CacheService.getScriptCache();
  var ck = 'tok:' + hash_(idToken);
  var cached = cache.get(ck);
  var c;
  if (cached) c = JSON.parse(cached);
  else {
    var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw err_('UNAUTHENTICATED', '로그인 정보가 만료되었거나 올바르지 않습니다. 다시 로그인해 주세요.');
    c = JSON.parse(res.getContentText());
  }
  var now = Math.floor(Date.now() / 1000);
  if (c.aud !== clientId) throw err_('UNAUTHENTICATED', '이 사이트용 로그인 정보가 아닙니다.');
  if (c.iss !== 'accounts.google.com' && c.iss !== 'https://accounts.google.com') throw err_('UNAUTHENTICATED', '로그인 발급자를 확인할 수 없습니다.');
  if (!c.exp || Number(c.exp) <= now) throw err_('UNAUTHENTICATED', '로그인 정보가 만료되었습니다. 다시 로그인해 주세요.');
  if (String(c.email_verified) !== 'true') throw err_('UNAUTHENTICATED', '이메일 인증이 완료된 Google 계정으로 로그인해 주세요.');
  if (!c.sub || !c.email) throw err_('UNAUTHENTICATED', '로그인 정보가 올바르지 않습니다.');
  if (!cached) {
    var ttl = Math.min(300, Number(c.exp) - now);
    if (ttl > 5) cache.put(ck, JSON.stringify({ aud: c.aud, iss: c.iss, exp: c.exp, email_verified: String(c.email_verified), sub: c.sub, email: c.email, name: c.name || '' }), ttl);
  }
  return c;
}

/* ---------------- 비밀번호 로그인 (Settings!adminPassword) ---------------- */
var SESSION_PREFIX = 'sess.';
var SESSION_TTL_SEC = 21600;      // 6시간(CacheService 최대값)
var LOGIN_FAIL_MAX = 10;          // 이 횟수만큼 틀리면
var LOGIN_LOCK_SEC = 600;         // 10분 동안 로그인 차단
var PASSWORD_ADMIN = { id: 'password-admin', authSubject: 'password', email: 'admin@password.local', displayName: '관리자', role: 'super_admin', status: 'active' };

function adminPassword_() {
  var row = findBy_('Settings', 'key', 'adminPassword');
  return row ? String(row.value == null ? '' : row.value).trim() : '';
}

function passwordLogin_(p) {
  var input = String((p && p.password) || '');
  if (!input) throw err_('VALIDATION', '비밀번호를 입력해 주세요.');
  if (input.length > 200) throw err_('UNAUTHENTICATED', '비밀번호가 올바르지 않습니다.');
  var saved = adminPassword_();
  if (!saved) throw err_('NOT_CONFIGURED', 'Settings 시트에 adminPassword 값이 없습니다. 시트에 key=adminPassword 행을 추가해 주세요.');
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('pwfail') || 0);
  if (fails >= LOGIN_FAIL_MAX) throw err_('LOCKED', '비밀번호를 여러 번 틀려 잠시 로그인이 막혔습니다. 10분 뒤에 다시 시도해 주세요.');
  // 길이에 상관없이 같은 길이의 해시끼리 비교
  if (hash_('pw|' + input.trim()) !== hash_('pw|' + saved)) {
    cache.put('pwfail', String(fails + 1), LOGIN_LOCK_SEC);
    audit_(PASSWORD_ADMIN, 'auth.login', 'Admin', '', 'fail', '비밀번호 불일치');
    throw err_('UNAUTHENTICATED', '비밀번호가 올바르지 않습니다.');
  }
  cache.remove('pwfail');
  var token = SESSION_PREFIX + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  cache.put('sess:' + hash_(token), JSON.stringify({ pwv: hash_('pwv|' + saved) }), SESSION_TTL_SEC);
  audit_(PASSWORD_ADMIN, 'auth.login', 'Admin', '', 'ok', 'password');
  return { token: token, user: publicUser_(PASSWORD_ADMIN), expiresIn: SESSION_TTL_SEC };
}

function sessionUser_(token) {
  var raw = CacheService.getScriptCache().get('sess:' + hash_(token));
  if (!raw) throw err_('UNAUTHENTICATED', '로그인이 만료되었습니다. 다시 로그인해 주세요.');
  var s = JSON.parse(raw);
  if (s.uid) {
    var u = findBy_('Users', 'id', s.uid);
    if (!u) throw err_('UNAUTHENTICATED', '회원 정보를 찾을 수 없습니다. 다시 로그인해 주세요.');
    return u;
  }
  // 시트에서 비밀번호를 바꾸면 기존 세션은 모두 무효
  if (s.pwv !== hash_('pwv|' + adminPassword_())) throw err_('UNAUTHENTICATED', '비밀번호가 바뀌어 다시 로그인해야 합니다.');
  return PASSWORD_ADMIN;
}

function passwordLogout_(token) {
  token = String(token || '');
  if (token.indexOf(SESSION_PREFIX) === 0) CacheService.getScriptCache().remove('sess:' + hash_(token));
  return { ok: true };
}

function superAdminEmails_() {
  return String(prop_('SUPER_ADMIN_EMAILS') || '').split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
}

// 등록된 회원을 찾습니다. 총괄 관리자 이메일(SUPER_ADMIN_EMAILS)만 신청서 없이 자동 등록합니다.
function memberByClaims_(c) {
  var email = String(c.email).toLowerCase();
  var isSuper = superAdminEmails_().indexOf(email) >= 0;
  var found = findBy_('Users', 'authSubject', String(c.sub));
  if (!found && !isSuper) return null;
  if (found && found.email === email && (!isSuper || (found.role === 'super_admin' && found.status === 'active'))) return found;
  return withLock_(function () {
    var now = nowIso_();
    var u = findBy_('Users', 'authSubject', String(c.sub));
    if (!u) {
      u = { id: uuid_(), authSubject: String(c.sub), email: email, displayName: clip_(c.name || email.split('@')[0], 60),
        role: 'super_admin', status: 'active', createdAt: now, updatedAt: now };
      insert_('Users', u);
      audit_({ id: u.id, email: email }, 'user.register', 'User', u.id, 'ok', u.role + '/' + u.status);
      return u;
    }
    var patch = { email: email, updatedAt: now };
    if (isSuper) { patch.role = 'super_admin'; patch.status = 'active'; }
    return update_('Users', u.id, patch);
  });
}

/* ---------------- 회원 로그인·가입 ---------------- */
var POSITIONS = ['수석교사', '교사', '교(원)장·교(원)감', '교육전문직', '기타'];

function memberOut_(u) {
  return { id: u.id, email: u.email, displayName: u.displayName, role: u.role, status: u.status, createdAt: u.createdAt,
    school: u.school || '', region: u.region || '', schoolLevel: u.schoolLevel || '', subject: u.subject || '', position: u.position || '' };
}
function issueMemberSession_(u) {
  var token = SESSION_PREFIX + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('sess:' + hash_(token), JSON.stringify({ uid: u.id }), SESSION_TTL_SEC);
  return { registered: true, token: token, expiresIn: SESSION_TTL_SEC, user: memberOut_(u) };
}
function memberLogin_(idToken) {
  var c = verifyIdToken_(String(idToken || ''));
  var u = memberByClaims_(c);
  // 미가입: 아무것도 저장하지 않고 신청서에 미리 채울 값만 돌려줍니다.
  if (!u) return { registered: false, email: String(c.email).toLowerCase(), name: clip_(c.name || '', 60) };
  return issueMemberSession_(u);
}
function memberFields_(d) {
  return {
    displayName: str_(d.displayName, 60, '이름', true), school: str_(d.school, 80, '소속 학교(기관)', true),
    region: oneOf_(d.region, TAXONOMY.REGIONS, '지역'), schoolLevel: oneOf_(d.schoolLevel, TAXONOMY.SCHOOL_LEVELS, '학교급'),
    subject: oneOf_(d.subject, ['초등'].concat(TAXONOMY.SUBJECTS), '교과', true), position: oneOf_(d.position, POSITIONS, '직위')
  };
}
function register_(idToken, d) {
  if (d.consent !== true) throw err_('VALIDATION', '개인정보 수집·이용에 동의해야 가입할 수 있습니다.');
  var c = verifyIdToken_(String(idToken || ''));
  var v = memberFields_(d);
  return withLock_(function () {
    ensureColumns_('Users');
    var u = findBy_('Users', 'authSubject', String(c.sub));
    if (u) return issueMemberSession_(u); // 두 번 눌러도 한 번만 등록
    var now = nowIso_();
    u = Object.assign({ id: uuid_(), authSubject: String(c.sub), email: String(c.email).toLowerCase(), role: 'member', status: 'pending',
      createdAt: now, updatedAt: now, consentAt: now }, v);
    insert_('Users', u);
    audit_(u, 'user.register', 'User', u.id, 'ok', 'member/pending');
    return issueMemberSession_(u);
  });
}
function updateMe_(d, user) {
  if (user.id === PASSWORD_ADMIN.id) throw err_('FORBIDDEN', '비밀번호 관리자는 회원 정보가 없습니다.');
  if (user.status === 'suspended') throw err_('FORBIDDEN', '이용이 정지된 계정입니다.');
  var v = memberFields_(d);
  return withLock_(function () {
    ensureColumns_('Users');
    var u = update_('Users', user.id, Object.assign({ updatedAt: nowIso_() }, v));
    audit_(user, 'user.updateMe', 'User', user.id, 'ok', '');
    return memberOut_(u);
  });
}
// 탈퇴: 회원 정보와 프로필 행을 지웁니다. 이미 올린 글은 남습니다.
function deleteMember_(u, actor, action) {
  return withLock_(function () {
    var pf = findBy_('Profiles', 'userId', u.id);
    if (pf) remove_('Profiles', pf.id);
    remove_('Users', u.id);
    audit_({ id: actor.id, email: actor.id === u.id ? '' : actor.email }, action, 'User', u.id, 'ok', '');
    return { id: u.id, deleted: true };
  });
}
function withdraw_(user) {
  if (user.role === 'super_admin') throw err_('FORBIDDEN', '총괄 관리자는 탈퇴할 수 없습니다. 역할을 먼저 바꿔 주세요.');
  if (user.status === 'suspended') throw err_('FORBIDDEN', '이용이 정지된 계정입니다. 운영자에게 문의해 주세요.');
  return deleteMember_(user, user, 'user.withdraw');
}

function requireRole_(user, minRole) {
  if (!user) throw err_('UNAUTHENTICATED', '로그인이 필요합니다.');
  if (user.status === 'suspended') throw err_('FORBIDDEN', '이용이 정지된 계정입니다.');
  if (user.status !== 'active') throw err_('FORBIDDEN', '관리자 승인을 기다리고 있는 계정입니다.');
  if ((ROLE_LEVEL[user.role] || 0) < ROLE_LEVEL[minRole]) throw err_('FORBIDDEN', '이 작업을 할 권한이 없습니다.');
}
function hasRole_(user, minRole) {
  return user && user.status === 'active' && (ROLE_LEVEL[user.role] || 0) >= ROLE_LEVEL[minRole];
}

function publicUser_(u) {
  return { id: u.id, email: u.email, displayName: u.displayName, role: u.role, status: u.status };
}

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
