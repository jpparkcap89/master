/**
 * 데이터 저장소 (Database.gs) — Google Sheets
 * - 시트를 공개 공유하지 마세요. 웹앱이 소유자 권한으로만 읽고 씁니다.
 * - ID는 서버가 UUID로 만듭니다. 행 번호를 ID로 쓰지 않습니다.
 * - 모든 문자열은 앞에 작은따옴표(')를 붙여 텍스트로 저장합니다:
 *   =, +, -, @ 로 시작하는 수식 주입과 날짜 자동 변환을 막습니다. (읽을 때는 따옴표가 빠집니다)
 * - setup() 은 기존 데이터를 지우지 않고 빠진 시트와 머리글만 추가합니다.
 */

var SCHEMA = {
  Settings: ['key', 'value', 'updatedAt'],
  Texts: ['id', 'value', 'updatedAt', 'updatedBy'],
  Users: ['id', 'authSubject', 'email', 'displayName', 'role', 'status', 'createdAt', 'updatedAt',
    'school', 'region', 'schoolLevel', 'subject', 'position', 'consentAt'],
  Profiles: ['id', 'userId', 'displayName', 'region', 'schoolLevel', 'subject', 'expertise', 'bio', 'photoId', 'consentAt', 'visibility', 'updatedAt'],
  Posts: ['id', 'categoryId', 'type', 'title', 'summary', 'body', 'authorId', 'authorName', 'region', 'schoolLevel', 'subject', 'tags',
    'status', 'visibility', 'featured', 'attachmentIds', 'reviewNote', 'publishedAt', 'createdAt', 'updatedAt', 'deletedAt', 'version'],
  Categories: ['id', 'parentId', 'name', 'order', 'active'],
  Resources: ['id', 'postId', 'sourceOrg', 'sourceUrl', 'year', 'region', 'issuedAt', 'verifiedAt', 'license', 'fileId', 'revision', 'status', 'visibility'],
  Files: ['id', 'ownerId', 'driveFileId', 'name', 'mimeType', 'size', 'visibility', 'createdAt'],
  Events: ['id', 'title', 'organizer', 'startAt', 'endAt', 'region', 'venue', 'link', 'status', 'createdAt', 'updatedAt', 'deletedAt'],
  Consultations: ['id', 'requesterId', 'category', 'subject', 'message', 'assignedTo', 'status', 'createdAt', 'updatedAt'],
  Statistics: ['id', 'year', 'region', 'schoolLevel', 'count', 'sourceUrl', 'verifiedAt', 'createdAt', 'deletedAt'],
  AuditLogs: ['id', 'actorId', 'actorEmail', 'action', 'targetType', 'targetId', 'timestamp', 'result', 'detail']
};
var NUMERIC = { version: 1, count: 1, size: 1, order: 1 };

/* ---------------- 스프레드시트 ---------------- */
var _ss = null;
function ss_() {
  if (_ss) return _ss;
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  _ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!_ss) throw err_('NOT_CONFIGURED', '데이터 시트가 연결되지 않았습니다.');
  return _ss;
}
function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw err_('NOT_CONFIGURED', '데이터 시트(' + name + ')가 없습니다. 편집기에서 setup()을 실행해 주세요.');
  return sh;
}

/**
 * 편집기에서 한 번 실행: 시트·머리글·기본 설정·분류·Drive 폴더를 준비합니다.
 * 기존 데이터는 지우지 않습니다. 실행 전 backup()을 먼저 실행하는 것을 권장합니다.
 */
function setup() {
  var ss = ss_();
  Object.keys(SCHEMA).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var want = SCHEMA[name];
    var lastCol = sh.getLastColumn();
    var have = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
    var missing = want.filter(function (h) { return have.indexOf(h) < 0; });
    if (missing.length) sh.getRange(1, have.length + 1, 1, missing.length).setValues([missing]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold');
  });
  var now = nowIso_();
  var defaults = { appName: '대한민국 수석교사', description: '교사 곁에 수석교사가 있습니다.', contact: '' };
  Object.keys(defaults).forEach(function (k) {
    if (!findBy_('Settings', 'key', k)) insert_('Settings', { key: k, value: defaults[k], updatedAt: now });
  });
  if (!rows_('Categories').length) {
    var order = 0;
    TAXONOMY.SECTIONS.forEach(function (s) {
      insert_('Categories', { id: s.key, parentId: '', name: s.title, order: ++order, active: 'Y' });
      s.cats.forEach(function (c) { insert_('Categories', { id: c.id, parentId: s.key, name: c.name, order: ++order, active: 'Y' }); });
    });
  }
  ensureFolder_('PUBLIC_FOLDER_ID', '수석교사_공개자료');
  ensureFolder_('PRIVATE_FOLDER_ID', '수석교사_비공개자료');
  ensureFolder_('BACKUP_FOLDER_ID', '수석교사_백업');
  // 사용하지 않는 기본 시트(시트1/Sheet1)는 비어 있으면 그대로 둡니다(사용자 데이터 보호).
  return selfCheck();
}

function ensureFolder_(propKey, name) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(propKey);
  if (id) { try { DriveApp.getFolderById(id); return id; } catch (e) { /* 다시 만듦 */ } }
  var f = DriveApp.createFolder(name);
  props.setProperty(propKey, f.getId());
  return f.getId();
}

/** 편집기에서 실행(또는 시간 트리거 등록): 스프레드시트 사본을 백업 폴더에 만듭니다. */
function backup() {
  var folderId = ensureFolder_('BACKUP_FOLDER_ID', '수석교사_백업');
  var name = ss_().getName() + '_백업_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd_HHmm');
  var copy = DriveApp.getFileById(ss_().getId()).makeCopy(name, DriveApp.getFolderById(folderId));
  console.log('백업 완료: ' + copy.getName());
  return copy.getId();
}

/* ---------------- 행 읽기·쓰기 ---------------- */
var _memo = {};
function rows_(name) {
  if (_memo[name]) return _memo[name];
  var sh = sheet_(name);
  var lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  if (lastRow < 1 || lastCol < 1) return (_memo[name] = []);
  var values = sh.getRange(1, 1, lastRow, lastCol).getValues();
  var head = values[0].map(String);
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var r = values[i];
    if (r.every(function (v) { return v === '' || v === null; })) continue;
    var o = {};
    head.forEach(function (h, j) { if (h) o[h] = readCell_(r[j], h); });
    Object.defineProperty(o, '_row', { value: i + 1, enumerable: false });
    out.push(o);
  }
  _memo[name] = out;
  return out;
}
function readCell_(v, h) {
  if (v instanceof Date) return isNaN(v) ? '' : v.toISOString();
  if (NUMERIC[h]) return v === '' ? 0 : Number(v);
  if (v === true) return 'Y';
  if (v === false) return '';
  return v === null || v === undefined ? '' : String(v);
}
function writeCell_(v, h) {
  if (v === null || v === undefined) return '';
  if (NUMERIC[h]) return Number(v) || 0;
  if (typeof v === 'boolean') v = v ? 'Y' : '';
  var s = String(v);
  return s === '' ? '' : "'" + s; // 텍스트로 강제: 수식 주입·자동 변환 방지
}
function headers_(name) {
  var sh = sheet_(name);
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
}
function findBy_(name, field, value) {
  var list = rows_(name);
  for (var i = 0; i < list.length; i++) if (list[i][field] === value) return list[i];
  return null;
}
function insert_(name, obj) {
  var head = headers_(name);
  var sh = sheet_(name);
  sh.getRange(sh.getLastRow() + 1, 1, 1, head.length).setValues([head.map(function (h) { return writeCell_(obj[h], h); })]);
  delete _memo[name];
  return obj;
}
function update_(name, id, patch) {
  delete _memo[name];
  var cur = findBy_(name, 'id', id);
  if (!cur) throw err_('NOT_FOUND', '대상을 찾을 수 없습니다.');
  var head = headers_(name);
  var next = {};
  head.forEach(function (h) { next[h] = Object.prototype.hasOwnProperty.call(patch, h) ? patch[h] : cur[h]; });
  sheet_(name).getRange(cur._row, 1, 1, head.length).setValues([head.map(function (h) { return writeCell_(next[h], h); })]);
  delete _memo[name];
  return next;
}

function remove_(name, id) {
  delete _memo[name];
  var cur = findBy_(name, 'id', id);
  if (!cur) throw err_('NOT_FOUND', '대상을 찾을 수 없습니다.');
  sheet_(name).deleteRow(cur._row);
  delete _memo[name];
}
// setup() 을 다시 실행하지 않아도 되도록, 나중에 추가된 시트가 없으면 만듭니다.
function ensureSheet_(name) {
  if (ss_().getSheetByName(name)) return;
  var sh = ss_().insertSheet(name);
  sh.getRange(1, 1, 1, SCHEMA[name].length).setValues([SCHEMA[name]]);
  sh.setFrozenRows(1);
}
// 예전에 만든 시트에 새 항목 칸이 없으면 머리글만 오른쪽에 덧붙입니다(기존 데이터는 그대로).
function ensureColumns_(name) {
  var have = headers_(name);
  var missing = SCHEMA[name].filter(function (h) { return have.indexOf(h) < 0; });
  if (!missing.length) return;
  sheet_(name).getRange(1, have.length + 1, 1, missing.length).setValues([missing]);
  delete _memo[name];
}

/* ---------------- 동시성 ---------------- */
var _locked = false;
function withLock_(fn) {
  if (_locked) return fn();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw err_('BUSY', '요청이 많아 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  _locked = true;
  try { _memo = {}; return fn(); }
  finally { _locked = false; SpreadsheetApp.flush(); lock.releaseLock(); }
}

/* ---------------- 감사 로그 ---------------- */
function audit_(actor, action, targetType, targetId, result, detail) {
  try {
    insert_('AuditLogs', { id: uuid_(), actorId: actor ? actor.id : '', actorEmail: actor ? actor.email : '', action: action,
      targetType: targetType || '', targetId: targetId || '', timestamp: nowIso_(), result: result || 'ok', detail: clip_(detail || '', 500) });
  } catch (e) { console.error('audit 실패', e); }
}

/* ---------------- 유틸 ---------------- */
function uuid_() { return Utilities.getUuid(); }
function nowIso_() { return new Date().toISOString(); }
function clip_(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) : s; }
function str_(v, max, label, required) {
  var s = String(v == null ? '' : v).replace(/\u0000/g, '').trim();
  if (required && !s) throw err_('VALIDATION', label + '을(를) 입력해 주세요.');
  if (s.length > max) throw err_('VALIDATION', label + '은(는) ' + max + '자 이하로 입력해 주세요.');
  return s;
}
function oneOf_(v, list, label, allowEmpty) {
  var s = String(v == null ? '' : v);
  if (allowEmpty && !s) return '';
  if (list.indexOf(s) < 0) throw err_('VALIDATION', label + ' 값이 올바르지 않습니다.');
  return s;
}
function url_(v, label) {
  var s = str_(v, 500, label);
  if (s && !/^https?:\/\/[^\s<>"']+$/i.test(s)) throw err_('VALIDATION', label + '은(는) http:// 또는 https:// 로 시작하는 주소여야 합니다.');
  return s;
}
function date_(v, label) {
  var s = String(v || '').trim();
  if (!s) return '';
  if (!/^\d{4}-\d{2}-\d{2}(T[\d:.+\-Z]+)?$/.test(s) || isNaN(new Date(s.length === 10 ? s + 'T00:00:00+09:00' : s))) throw err_('VALIDATION', label + ' 날짜 형식이 올바르지 않습니다.');
  return s;
}
function page_(p) {
  var size = Math.min(Math.max(parseInt(p.pageSize, 10) || APP.PAGE_DEFAULT, 1), APP.PAGE_MAX);
  var page = Math.max(parseInt(p.page, 10) || 1, 1);
  return { size: size, page: page };
}
function paginate_(list, p, mapFn) {
  var pg = page_(p);
  var total = list.length, pages = Math.max(1, Math.ceil(total / pg.size));
  var page = Math.min(pg.page, pages);
  return { items: list.slice((page - 1) * pg.size, page * pg.size).map(mapFn || function (x) { return x; }), total: total, page: page, pageSize: pg.size, totalPages: pages };
}
