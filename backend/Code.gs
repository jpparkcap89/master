/**
 * 대한민국 수석교사 — GAS 웹앱 진입점 (Code.gs)
 *
 * 배포 설정: 실행 사용자 = 나(스크립트 소유자), 액세스 권한 = 모든 사용자
 *  - doGet  : 공개 조회 전용(민감정보 없음, 캐시 사용)
 *  - doPost : 인증이 필요한 요청. 본문(text/plain JSON)에 Google ID 토큰을 담아 보냅니다.
 *             { action, idToken, requestId, payload }
 * 공통 응답: { ok: true, data: {...}, error: null } / { ok: false, data: null, error: { code, message } }
 *
 * 비밀값·설정은 스크립트 속성(프로젝트 설정 > 스크립트 속성)에 둡니다. 코드에 넣지 마세요.
 *  관리자 비밀번호는 스프레드시트 Settings 시트의 key=adminPassword 행 value 에 둡니다(공개 응답에 포함되지 않음).
 *  GOOGLE_CLIENT_ID     (선택) OAuth 웹 클라이언트 ID — 프론트 config.js 와 같은 값
 *  SUPER_ADMIN_EMAILS   (선택) 초기 총괄 관리자 이메일, 쉼표로 구분
 *  SPREADSHEET_ID       (선택) 비우면 이 스크립트가 연결된 스프레드시트를 사용
 *  PUBLIC_FOLDER_ID / PRIVATE_FOLDER_ID / BACKUP_FOLDER_ID (선택) setup() 이 없으면 만듭니다
 */

var APP = {
  VERSION: '1.2.0',
  PAGE_DEFAULT: 12,
  PAGE_MAX: 30,
  PUBLIC_CACHE_SEC: 120,
  IDEMPOTENCY_SEC: 600
};

/* ---------------- 공통 오류 ---------------- */
function AppError(code, message) { this.code = code; this.message = message; }
function err_(code, message) { return new AppError(code, message); }

/* ---------------- 공개 조회 ---------------- */
var PUBLIC_ACTIONS = {
  health: function () { return { status: 'ok', version: APP.VERSION, time: new Date().toISOString() }; },
  getSettings: function () { return publicSettings_(); },
  listCategories: function () { return { items: TAXONOMY.SECTIONS }; },
  listPosts: function (p) { return listPublicPosts_(p); },
  search: function (p) {
    if (!String(p.q || '').trim()) throw err_('BAD_REQUEST', '검색어를 입력해 주세요.');
    return listPublicPosts_(p);
  },
  getPost: function (p) { return getPublicPost_(p.id); },
  listEvents: function (p) { return listPublicEvents_(p); },
  listStatistics: function () { return listPublicStatistics_(); },
  listProfiles: function (p) { return listPublicProfiles_(p); }
};

/* ---------------- 인증이 필요한 요청 ---------------- */
var PRIVATE_ACTIONS = {
  me: function (p, u) { return u.id === PASSWORD_ADMIN.id ? publicUser_(u) : memberOut_(u); },
  // 회원
  updateMe: function (p, u) { return updateMe_(p, u); },
  withdraw: function (p, u) { return withdraw_(u); },
  memberGetPost: function (p, u) { requireRole_(u, 'member'); return getMemberPost_(p.id); },
  memberGetFile: function (p, u) { requireRole_(u, 'member'); return getMemberFile_(p); },
  // 콘텐츠
  submitPost: function (p, u) { return savePost_(p, u, true); },
  updatePost: function (p, u) { return savePost_(p, u, false); },
  reviewPost: function (p, u) { return reviewPost_(p, u); },
  deletePost: function (p, u) { return deletePost_(p, u); },
  adminListPosts: function (p, u) { return adminListPosts_(p, u); },
  adminGetPost: function (p, u) { return adminGetPost_(p, u); },
  uploadFile: function (p, u) { return uploadFile_(p, u); },
  // 일정·통계
  adminListEvents: function (p, u) { requireRole_(u, 'editor'); return adminListEvents_(); },
  saveEvent: function (p, u) { requireRole_(u, 'editor'); return saveEvent_(p, u); },
  deleteEvent: function (p, u) { requireRole_(u, 'editor'); return deleteEvent_(p, u); },
  adminListStatistics: function (p, u) { requireRole_(u, 'editor'); return adminListStatistics_(); },
  saveStatistic: function (p, u) { requireRole_(u, 'editor'); return saveStatistic_(p, u); },
  deleteStatistic: function (p, u) { requireRole_(u, 'editor'); return deleteStatistic_(p, u); },
  // 관리
  updateTexts: function (p, u) { requireRole_(u, 'editor'); return updateTexts_(p, u); },
  adminDashboard: function (p, u) { requireRole_(u, 'editor'); return adminDashboard_(); },
  manageUsers: function (p, u) { requireRole_(u, 'super_admin'); return manageUsers_(p, u); },
  getAdminSettings: function (p, u) { requireRole_(u, 'super_admin'); return publicSettings_(); },
  updateSettings: function (p, u) { requireRole_(u, 'super_admin'); return updateSettings_(p, u); },
  listAuditLogs: function (p, u) { requireRole_(u, 'super_admin'); return listAuditLogs_(p); },
  // 2단계 대비
  updateProfile: function (p, u) { requireRole_(u, 'member'); return updateProfile_(p, u); },
  submitConsultation: function (p, u) { requireRole_(u, 'member'); return submitConsultation_(p, u); }
};
// 로그인 전에 부를 수 있는 POST 요청(각 함수가 비밀번호나 Google 토큰을 직접 확인)
var OPEN_ACTIONS = { adminLogin: 1, logout: 1, memberLogin: 1, register: 1 };
// 조회만 하는 비공개 요청(중복 요청 식별 대상에서 제외)
var READ_ONLY = { me: 1, memberGetPost: 1, memberGetFile: 1, adminListPosts: 1, adminGetPost: 1, adminListEvents: 1, adminListStatistics: 1, adminDashboard: 1, getAdminSettings: 1, listAuditLogs: 1 };

function doGet(e) {
  return respond_(function () {
    var p = (e && e.parameter) || {};
    var action = String(p.action || 'health');
    var h = PUBLIC_ACTIONS[action];
    if (!h) throw err_('BAD_REQUEST', '지원하지 않는 요청입니다.');
    return publicCached_(action, p, h);
  });
}

function doPost(e) {
  return respond_(function () {
    var body;
    try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
    catch (x) { throw err_('BAD_REQUEST', '요청 형식이 올바르지 않습니다.'); }
    var action = String(body.action || '');
    var h = PRIVATE_ACTIONS[action];
    if (!h && !OPEN_ACTIONS[action]) throw err_('BAD_REQUEST', '지원하지 않는 요청입니다.');
    if (body.payload && typeof body.payload !== 'object') throw err_('BAD_REQUEST', '요청 형식이 올바르지 않습니다.');
    if (action === 'adminLogin') return passwordLogin_(body.payload || {});
    if (action === 'logout') return passwordLogout_(body.idToken);
    if (action === 'memberLogin') return memberLogin_(body.idToken);
    if (action === 'register') return register_(body.idToken, body.payload || {});
    var user = authenticate_(body.idToken);
    if (READ_ONLY[action]) return h(body.payload || {}, user);
    return idempotent_(user, body.requestId, action, function () {
      var out = h(body.payload || {}, user);
      bumpCache_();
      return out;
    });
  });
}

function respond_(fn) {
  var out;
  try {
    out = { ok: true, data: fn(), error: null };
  } catch (e) {
    if (e instanceof AppError) out = { ok: false, data: null, error: { code: e.code, message: e.message } };
    else {
      console.error(e && e.stack ? e.stack : e);
      out = { ok: false, data: null, error: { code: 'INTERNAL', message: '서버에서 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' } };
    }
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- 공개 캐시 (공개 응답만 저장) ---------------- */
function publicCached_(action, params, handler) {
  var cache = CacheService.getScriptCache();
  var keys = Object.keys(params).filter(function (k) { return k !== 'action' && k !== 'callback'; }).sort();
  var raw = action + '|' + keys.map(function (k) { return k + '=' + params[k]; }).join('&');
  var key = 'pub:' + cacheVersion_() + ':' + hash_(raw);
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var data = handler(params);
  var s = JSON.stringify(data);
  if (s.length < 90000) cache.put(key, s, APP.PUBLIC_CACHE_SEC);
  return data;
}
function cacheVersion_() {
  var c = CacheService.getScriptCache();
  var v = c.get('pubver');
  if (!v) { v = PropertiesService.getScriptProperties().getProperty('CACHE_VER') || '1'; c.put('pubver', v, 21600); }
  return v;
}
function bumpCache_() {
  var v = Date.now() + '-' + Math.random().toString(36).slice(2, 8); // 같은 순간에 두 번 저장해도 캐시가 새로 만들어지도록
  PropertiesService.getScriptProperties().setProperty('CACHE_VER', v);
  CacheService.getScriptCache().put('pubver', v, 21600);
}

/* ---------------- 중복 요청 식별 ---------------- */
function idempotent_(user, requestId, action, fn) {
  var rid = String(requestId || '');
  if (!/^[\w-]{8,80}$/.test(rid)) return fn();
  var cache = CacheService.getScriptCache();
  var key = 'req:' + hash_(user.id + '|' + action + '|' + rid);
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var out = fn();
  var s = JSON.stringify(out);
  if (s.length < 90000) cache.put(key, s, APP.IDEMPOTENCY_SEC);
  return out;
}

function hash_(s) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

/* 편집기에서 실행: 배포 전 점검 */
function selfCheck() {
  var props = PropertiesService.getScriptProperties();
  var report = {
    spreadsheet: ss_().getName(),
    adminPassword: adminPassword_() ? '설정됨' : '없음(Settings 시트에 adminPassword 행 필요)',
    GOOGLE_CLIENT_ID: props.getProperty('GOOGLE_CLIENT_ID') ? '설정됨' : '없음(Google 로그인 미사용)',
    SUPER_ADMIN_EMAILS: props.getProperty('SUPER_ADMIN_EMAILS') ? '설정됨' : '없음(총괄 관리자 지정 불가)',
    sheets: Object.keys(SCHEMA).map(function (n) { return n + ':' + (ss_().getSheetByName(n) ? 'OK' : '없음'); }).join(', ')
  };
  console.log(JSON.stringify(report, null, 2));
  return report;
}
