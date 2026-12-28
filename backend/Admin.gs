/**
 * 관리 기능 (Admin.gs): 설정, 회원, 감사 로그, 일정, 통계, 프로필, 상담
 */

var PUBLIC_SETTING_KEYS = ['appName', 'description', 'contact'];

/* ---------------- 설정 ---------------- */
function publicSettings_() {
  var out = {};
  rows_('Settings').forEach(function (r) { if (PUBLIC_SETTING_KEYS.indexOf(r.key) >= 0) out[r.key] = r.value; });
  PUBLIC_SETTING_KEYS.forEach(function (k) { if (out[k] === undefined) out[k] = ''; });
  if (!out.appName) out.appName = '대한민국 수석교사';
  out.googleClientId = prop_('GOOGLE_CLIENT_ID') || ''; // 공개값: 회원 로그인 버튼에 사용
  // 자료가 있는 분류만 메뉴와 탭에 보이도록 건수를 함께 알려 줍니다.
  out.counts = {};
  rows_('Posts').forEach(function (p) { if (isListed_(p)) out.counts[p.categoryId] = (out.counts[p.categoryId] || 0) + 1; });
  out.texts = {};
  if (ss_().getSheetByName('Texts')) rows_('Texts').forEach(function (t) { out.texts[t.id] = t.value; });
  return out;
}
/* 페이지 문구: { "페이지.원문해시": "새 글" }. 빈 글을 보내면 수정본을 지워 원래 글로 돌아갑니다. */
function updateTexts_(d, user) {
  var items = d.items && typeof d.items === 'object' ? d.items : {};
  var keys = Object.keys(items);
  if (!keys.length || keys.length > 100) throw err_('VALIDATION', '저장할 내용이 올바르지 않습니다.');
  var vals = {};
  keys.forEach(function (k) {
    if (!/^[a-z0-9-]{1,30}\.[a-z0-9]{1,10}(-\d{1,3})?$/.test(k)) throw err_('VALIDATION', '문구 위치 정보가 올바르지 않습니다.');
    vals[k] = str_(items[k], 3000, '문구');
  });
  return withLock_(function () {
    ensureSheet_('Texts');
    var now = nowIso_();
    keys.forEach(function (k) {
      var cur = findBy_('Texts', 'id', k);
      if (!vals[k]) { if (cur) remove_('Texts', k); return; }
      if (cur) update_('Texts', k, { value: vals[k], updatedAt: now, updatedBy: user.email });
      else insert_('Texts', { id: k, value: vals[k], updatedAt: now, updatedBy: user.email });
    });
    audit_(user, 'texts.update', 'Texts', '', 'ok', keys.join(', '));
    return { saved: keys.length };
  });
}
function updateSettings_(d, user) {
  var vals = {
    appName: str_(d.appName, 60, '사이트 이름', true),
    description: str_(d.description, 200, '사이트 설명'),
    contact: str_(d.contact, 120, '문의 이메일')
  };
  if (vals.contact && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(vals.contact)) throw err_('VALIDATION', '문의 이메일 형식이 올바르지 않습니다.');
  return withLock_(function () {
    var now = nowIso_();
    Object.keys(vals).forEach(function (k) {
      var row = findBy_('Settings', 'key', k);
      if (row) {
        var sh = sheet_('Settings'), head = headers_('Settings');
        sh.getRange(row._row, head.indexOf('value') + 1).setValue(writeCell_(vals[k], 'value'));
        sh.getRange(row._row, head.indexOf('updatedAt') + 1).setValue(writeCell_(now, 'updatedAt'));
        delete _memo.Settings;
      } else insert_('Settings', { key: k, value: vals[k], updatedAt: now });
    });
    audit_(user, 'settings.update', 'Settings', '', 'ok', JSON.stringify(vals));
    return publicSettings_();
  });
}

/* ---------------- 대시보드 ---------------- */
function adminDashboard_() {
  var posts = rows_('Posts').filter(function (p) { return !p.deletedAt; });
  var count = function (st) { return posts.filter(function (p) { return p.status === st; }).length; };
  return {
    pending: count('submitted') + count('review'),
    published: count('published'),
    draft: count('draft'),
    pendingUsers: rows_('Users').filter(function (u) { return u.status === 'pending'; }).length,
    recent: posts.slice().sort(function (a, b) { return String(b.updatedAt).localeCompare(String(a.updatedAt)); }).slice(0, 6)
      .map(function (p) { return { id: p.id, title: p.title, status: p.status, updatedAt: p.updatedAt }; })
  };
}

/* ---------------- 회원 ---------------- */
function manageUsers_(d, user) {
  var op = String(d.op || 'list');
  if (op === 'list') {
    return { items: rows_('Users').slice().sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); })
      .map(memberOut_) };
  }
  if (op !== 'setRole' && op !== 'setStatus' && op !== 'remove') throw err_('BAD_REQUEST', '지원하지 않는 작업입니다.');
  var id = String(d.id || '');
  if (id === user.id) throw err_('FORBIDDEN', '자기 자신의 역할이나 상태는 바꿀 수 없습니다.');
  if (op === 'remove') {
    var gone = findBy_('Users', 'id', id);
    if (!gone) throw err_('NOT_FOUND', '회원을 찾을 수 없습니다.');
    if (gone.role === 'super_admin') throw err_('FORBIDDEN', '총괄 관리자는 삭제할 수 없습니다. 역할을 먼저 바꿔 주세요.');
    return deleteMember_(gone, user, 'user.remove');
  }
  var value = op === 'setRole' ? oneOf_(d.value, ROLES, '역할') : oneOf_(d.value, USER_STATUSES, '상태');
  return withLock_(function () {
    var target = findBy_('Users', 'id', id);
    if (!target) throw err_('NOT_FOUND', '회원을 찾을 수 없습니다.');
    var patch = { updatedAt: nowIso_() };
    patch[op === 'setRole' ? 'role' : 'status'] = value;
    update_('Users', id, patch);
    audit_(user, 'user.' + op, 'User', id, 'ok', target.email + ' → ' + value);
    return { id: id, ok: true };
  });
}

/* ---------------- 감사 로그 ---------------- */
function listAuditLogs_(d) {
  var size = Math.min(Math.max(parseInt(d.pageSize, 10) || 100, 1), 200);
  return { items: rows_('AuditLogs').slice(-size).reverse() };
}

/* ---------------- 일정 ---------------- */
function eventOut_(e) {
  return { id: e.id, title: e.title, organizer: e.organizer, startAt: e.startAt, endAt: e.endAt, region: e.region, venue: e.venue, link: e.link, status: e.status };
}
function listPublicEvents_(p) {
  var from = date_(p.from, '시작일') || Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  var list = rows_('Events').filter(function (e) {
    return !e.deletedAt && e.status === 'published' && String(e.endAt || e.startAt).slice(0, 10) >= from && (!p.region || e.region === p.region);
  }).sort(function (a, b) { return String(a.startAt).localeCompare(String(b.startAt)); });
  var size = Math.min(Math.max(parseInt(p.pageSize, 10) || 20, 1), 50);
  return { items: list.slice(0, size).map(eventOut_), total: list.length };
}
function adminListEvents_() {
  return { items: rows_('Events').filter(function (e) { return !e.deletedAt; })
    .sort(function (a, b) { return String(b.startAt).localeCompare(String(a.startAt)); }).map(eventOut_) };
}
function saveEvent_(d, user) {
  var v = {
    title: str_(d.title, 200, '일정 이름', true), organizer: str_(d.organizer, 100, '주최'),
    startAt: date_(d.startAt, '시작일'), endAt: date_(d.endAt, '종료일'),
    region: oneOf_(d.region || '전국', TAXONOMY.REGIONS, '지역'), venue: str_(d.venue, 100, '장소'),
    link: url_(d.link, '안내 링크'), status: oneOf_(d.status || 'published', ['published', 'hidden'], '상태')
  };
  if (!v.startAt) throw err_('VALIDATION', '시작일을 입력해 주세요.');
  if (v.endAt && v.endAt < v.startAt) throw err_('VALIDATION', '종료일은 시작일보다 빠를 수 없습니다.');
  return withLock_(function () {
    var now = nowIso_(), id = String(d.id || '');
    if (id) {
      var cur = findBy_('Events', 'id', id);
      if (!cur || cur.deletedAt) throw err_('NOT_FOUND', '일정을 찾을 수 없습니다.');
      update_('Events', id, Object.assign({ updatedAt: now }, v));
    } else {
      id = uuid_();
      insert_('Events', Object.assign({ id: id, createdAt: now, updatedAt: now, deletedAt: '' }, v));
    }
    audit_(user, d.id ? 'event.update' : 'event.create', 'Event', id, 'ok', v.title);
    return { id: id };
  });
}
function deleteEvent_(d, user) {
  return withLock_(function () {
    var cur = findBy_('Events', 'id', String(d.id || ''));
    if (!cur || cur.deletedAt) throw err_('NOT_FOUND', '일정을 찾을 수 없습니다.');
    update_('Events', cur.id, { deletedAt: nowIso_(), updatedAt: nowIso_() });
    audit_(user, 'event.delete', 'Event', cur.id, 'ok', cur.title);
    return { id: cur.id, deleted: true };
  });
}

/* ---------------- 통계 (출처·확인일이 있는 것만 공개) ---------------- */
function statOut_(s) { return { id: s.id, year: s.year, region: s.region, schoolLevel: s.schoolLevel, count: s.count, sourceUrl: s.sourceUrl, verifiedAt: s.verifiedAt }; }
function listPublicStatistics_() {
  return { items: rows_('Statistics').filter(function (s) { return !s.deletedAt && s.sourceUrl && s.verifiedAt; })
    .sort(function (a, b) { return String(b.year).localeCompare(String(a.year)) || TAXONOMY.REGIONS.indexOf(a.region) - TAXONOMY.REGIONS.indexOf(b.region); }).map(statOut_) };
}
function adminListStatistics_() {
  return { items: rows_('Statistics').filter(function (s) { return !s.deletedAt; }).map(statOut_) };
}
function saveStatistic_(d, user) {
  var year = str_(d.year, 4, '연도', true);
  if (!/^\d{4}$/.test(year)) throw err_('VALIDATION', '연도는 네 자리 숫자로 입력해 주세요.');
  var count = String(d.count || '');
  if (!/^\d{1,6}$/.test(count)) throw err_('VALIDATION', '인원은 숫자로 입력해 주세요.');
  var v = { year: year, region: oneOf_(d.region, TAXONOMY.REGIONS, '지역'), schoolLevel: oneOf_(d.schoolLevel, TAXONOMY.SCHOOL_LEVELS, '학교급', true),
    count: Number(count), sourceUrl: url_(d.sourceUrl, '출처 URL'), verifiedAt: date_(d.verifiedAt, '확인일') };
  if (!v.sourceUrl || !v.verifiedAt) throw err_('VALIDATION', '출처 URL과 확인일은 반드시 입력해야 합니다.');
  return withLock_(function () {
    var id = uuid_();
    insert_('Statistics', Object.assign({ id: id, createdAt: nowIso_(), deletedAt: '' }, v));
    audit_(user, 'stat.create', 'Statistic', id, 'ok', v.year + ' ' + v.region + ' ' + v.count);
    return { id: id };
  });
}
function deleteStatistic_(d, user) {
  return withLock_(function () {
    var cur = findBy_('Statistics', 'id', String(d.id || ''));
    if (!cur || cur.deletedAt) throw err_('NOT_FOUND', '항목을 찾을 수 없습니다.');
    update_('Statistics', cur.id, { deletedAt: nowIso_() });
    audit_(user, 'stat.delete', 'Statistic', cur.id, 'ok', '');
    return { id: cur.id, deleted: true };
  });
}

/* ---------------- 프로필 (2단계: 본인 동의 기반 공개) ---------------- */
function listPublicProfiles_(p) {
  var activeUsers = {};
  rows_('Users').forEach(function (u) { if (u.status === 'active') activeUsers[u.id] = 1; });
  var list = rows_('Profiles').filter(function (x) {
    return x.visibility === 'public' && x.consentAt && activeUsers[x.userId] && (!p.region || x.region === p.region) && (!p.schoolLevel || x.schoolLevel === p.schoolLevel) && (!p.subject || x.subject === p.subject);
  });
  return paginate_(list, p, function (x) {
    return { id: x.id, displayName: x.displayName, region: x.region, schoolLevel: x.schoolLevel, subject: x.subject, expertise: x.expertise, bio: x.bio };
  });
}
function updateProfile_(d, user) {
  var v = {
    displayName: str_(d.displayName || user.displayName, 60, '이름', true),
    region: oneOf_(d.region, TAXONOMY.REGIONS, '지역', true), schoolLevel: oneOf_(d.schoolLevel, TAXONOMY.SCHOOL_LEVELS, '학교급', true),
    subject: oneOf_(d.subject, TAXONOMY.SUBJECTS, '교과', true), expertise: str_(d.expertise, 200, '전문 분야'), bio: str_(d.bio, 1000, '소개'),
    visibility: oneOf_(d.visibility || 'private', ['public', 'private'], '공개 여부')
  };
  if (v.visibility === 'public' && d.consent !== true) throw err_('VALIDATION', '프로필을 공개하려면 공개 동의가 필요합니다.');
  return withLock_(function () {
    var now = nowIso_();
    var cur = findBy_('Profiles', 'userId', user.id);
    var patch = Object.assign({ updatedAt: now, consentAt: v.visibility === 'public' ? ((cur && cur.consentAt) || now) : '' }, v);
    if (cur) update_('Profiles', cur.id, patch);
    else insert_('Profiles', Object.assign({ id: uuid_(), userId: user.id, photoId: '' }, patch));
    audit_(user, 'profile.update', 'Profile', user.id, 'ok', v.visibility);
    return { ok: true };
  });
}

/* ---------------- 컨설팅 신청 (2단계: 공개 목록에 노출하지 않음) ---------------- */
function submitConsultation_(d, user) {
  var v = { category: str_(d.category, 50, '분야', true), subject: str_(d.subject, 200, '제목', true), message: str_(d.message, 5000, '내용', true) };
  return withLock_(function () {
    var id = uuid_(), now = nowIso_();
    insert_('Consultations', Object.assign({ id: id, requesterId: user.id, assignedTo: '', status: 'received', createdAt: now, updatedAt: now }, v));
    audit_(user, 'consultation.create', 'Consultation', id, 'ok', '');
    return { id: id, status: 'received' };
  });
}
