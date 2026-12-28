/**
 * 콘텐츠·자료 (Posts.gs)
 * 상태 흐름: draft(임시저장) → submitted(제출) → review(심사) → published(게시) 또는 rejected(반려) → archived(보관)
 * 삭제는 논리 삭제(deletedAt 기록)입니다.
 * 공개 범위(visibility): public(전체 공개) / members(회원 전용: 비회원에게는 제목·요약만) / private(비공개)
 * 공개 응답에는 작성자 ID·이메일, 반려 사유, 비공개 첨부 등 내부 정보를 넣지 않습니다.
 */

var POST_STATUSES = ['draft', 'submitted', 'review', 'published', 'rejected', 'archived'];
var POST_TYPES = ['post', 'resource', 'notice', 'briefing', 'case'];
var MEMBER_STATUSES = ['draft', 'submitted'];

function splitList_(s) { return String(s || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean); }
// 목록에 나오는 글: 전체 공개 + 회원 전용(잠긴 채로 제목·요약만)
function isListed_(p) { return !p.deletedAt && p.status === 'published' && (p.visibility === 'public' || p.visibility === 'members'); }

function resourceMap_() {
  var m = {};
  rows_('Resources').forEach(function (r) { m[r.postId] = r; });
  return m;
}
function fileMap_() {
  var m = {};
  rows_('Files').forEach(function (f) { m[f.id] = f; });
  return m;
}
function fileOut_(f, includePrivate) {
  if (!f) return null;
  if (f.visibility !== 'public' && !includePrivate) return null;
  return { id: f.id, name: f.name, mimeType: f.mimeType, size: f.size, visibility: f.visibility,
    url: f.visibility === 'public' ? 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(f.driveFileId) : 'https://drive.google.com/file/d/' + encodeURIComponent(f.driveFileId) + '/view' };
}

// unlocked: 회원 전용 글의 본문·출처 링크·첨부까지 넣을지(승인 회원·관리자 요청일 때만 true)
function toPublicPost_(p, res, files, withBody, unlocked) {
  var r = res[p.id] || {};
  var locked = p.visibility === 'members' && !unlocked;
  var o = {
    id: p.id, section: String(p.categoryId).split('.')[0], categoryId: p.categoryId, type: p.type, title: p.title, summary: p.summary,
    authorName: p.authorName, region: p.region, schoolLevel: p.schoolLevel, subject: p.subject, tags: splitList_(p.tags),
    status: p.status, visibility: p.visibility, featured: p.featured === 'Y', publishedAt: p.publishedAt, updatedAt: p.updatedAt, version: p.version,
    resource: { sourceOrg: r.sourceOrg || '', sourceUrl: locked ? '' : (r.sourceUrl || ''), year: r.year || '', issuedAt: r.issuedAt || '', verifiedAt: r.verifiedAt || '', license: r.license || '', revision: r.revision || '', status: r.status || 'current' },
    attachments: locked ? [] : splitList_(p.attachmentIds).map(function (id) {
      var f = files[id];
      if (unlocked && f && f.visibility === 'members') return { id: f.id, name: f.name, mimeType: f.mimeType, size: f.size, visibility: 'members', url: '' };
      return fileOut_(f, false);
    }).filter(Boolean)
  };
  if (locked) o.locked = true;
  if (withBody) o.body = locked ? '' : p.body;
  return o;
}

function norm_(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }

// 프론트엔드 api.js 의 filterPosts 와 같은 규칙
function filterPosts_(list, p, res) {
  var q = norm_(p.q);
  var out = list.filter(function (x) {
    if (p.section && String(x.categoryId).split('.')[0] !== p.section) return false;
    if (p.category && x.categoryId !== p.category) return false;
    if (p.region && x.region !== p.region) return false;
    if (p.schoolLevel && x.schoolLevel !== p.schoolLevel) return false;
    if (p.subject && x.subject !== p.subject) return false;
    if (p.year) { var y = (res[x.id] && res[x.id].year) || String(x.publishedAt || '').slice(0, 4); if (String(y) !== String(p.year)) return false; }
    if (p.tag && splitList_(x.tags).indexOf(p.tag) < 0) return false;
    if (p.featured && x.featured !== 'Y') return false;
    if (q) {
      var r = res[x.id] || {};
      // 회원 전용 글은 본문 낱말로 찾히지 않게 합니다(본문 내용이 검색으로 새는 것을 막음)
      var hay = norm_([x.title, x.summary, x.visibility === 'members' ? '' : x.body, x.tags, x.authorName, r.sourceOrg].join(' '));
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  });
  var sort = p.sort || 'latest';
  out.sort(function (a, b) {
    if (sort === 'title') return String(a.title).localeCompare(String(b.title), 'ko');
    var d = String(a.publishedAt || a.updatedAt).localeCompare(String(b.publishedAt || b.updatedAt));
    return sort === 'oldest' ? d : -d;
  });
  return out;
}

function listPublicPosts_(p) {
  var res = resourceMap_(), files = fileMap_();
  var list = filterPosts_(rows_('Posts').filter(isListed_), p, res);
  return paginate_(list, p, function (x) { return toPublicPost_(x, res, files, false); });
}

function getPublicPost_(id, unlocked) {
  id = String(id || '');
  var p = findBy_('Posts', 'id', id);
  if (!p || !isListed_(p)) throw err_('NOT_FOUND', '요청한 자료를 찾을 수 없습니다.');
  var res = resourceMap_(), files = fileMap_();
  var related = filterPosts_(rows_('Posts').filter(isListed_), { category: p.categoryId }, res)
    .filter(function (x) { return x.id !== p.id; }).slice(0, 4).map(function (x) { return toPublicPost_(x, res, files, false); });
  return { post: toPublicPost_(p, res, files, true, unlocked), related: related };
}
function getMemberPost_(id) { return getPublicPost_(id, true); }

// 회원 전용 첨부: Drive 링크를 공개하지 않고, 승인 회원에게만 파일 내용을 직접 전달합니다.
function getMemberFile_(d) {
  var p = findBy_('Posts', 'id', String(d.postId || ''));
  var f = findBy_('Files', 'id', String(d.fileId || ''));
  if (!p || !isListed_(p) || !f || f.visibility === 'private' || splitList_(p.attachmentIds).indexOf(f.id) < 0) throw err_('NOT_FOUND', '파일을 찾을 수 없습니다.');
  var blob = DriveApp.getFileById(f.driveFileId).getBlob();
  return { name: f.name, mimeType: f.mimeType, base64: Utilities.base64Encode(blob.getBytes()) };
}

// 글의 공개 범위에 맞춰 첨부 파일의 Drive 공유를 맞춥니다. 비공개로 올린 파일은 건드리지 않습니다.
function syncFiles_(ids, postVisibility) {
  var want = postVisibility === 'public' ? 'public' : 'members';
  ids.forEach(function (id) {
    var f = findBy_('Files', 'id', id);
    if (!f || f.visibility === 'private' || f.visibility === want) return;
    try {
      var file = DriveApp.getFileById(f.driveFileId);
      if (want === 'public') file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      else file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.EDIT);
    } catch (e) { throw err_('DRIVE_POLICY', '첨부 파일의 공유 설정을 바꾸지 못했습니다. 파일을 다시 올리거나 Drive 설정을 확인해 주세요.'); }
    update_('Files', f.id, { visibility: want });
  });
}

/* ---------------- 관리·제출 ---------------- */
function canEditPost_(post, user) {
  if (hasRole_(user, 'editor')) return true;
  return hasRole_(user, 'member') && post.authorId === user.id && (post.status === 'draft' || post.status === 'rejected');
}

function validatePost_(d, user) {
  var cat = String(d.categoryId || '');
  if (!categoryById_(cat)) throw err_('VALIDATION', '분류를 선택해 주세요.');
  var tags = (Array.isArray(d.tags) ? d.tags : splitList_(d.tags)).map(function (t) { return str_(t, 30, '태그').replace(/,/g, ' '); }).filter(Boolean);
  if (tags.length > 20) throw err_('VALIDATION', '태그는 20개까지 넣을 수 있습니다.');
  var ids = (Array.isArray(d.attachmentIds) ? d.attachmentIds : []).map(String);
  if (ids.length > 20) throw err_('VALIDATION', '첨부 파일은 20개까지 넣을 수 있습니다.');
  var files = fileMap_();
  ids.forEach(function (id) {
    var f = files[id];
    if (!f) throw err_('VALIDATION', '첨부 파일 정보를 찾을 수 없습니다. 다시 올려 주세요.');
    if (f.ownerId !== user.id && !hasRole_(user, 'editor')) throw err_('FORBIDDEN', '다른 사람이 올린 파일은 첨부할 수 없습니다.');
  });
  var r = d.resource || {};
  var year = str_(r.year, 4, '적용 연도');
  if (year && !/^\d{4}$/.test(year)) throw err_('VALIDATION', '적용 연도는 네 자리 숫자로 입력해 주세요.');
  return {
    post: {
      categoryId: cat,
      type: oneOf_(d.type || 'post', POST_TYPES, '유형'),
      title: str_(d.title, 200, '제목', true),
      summary: str_(d.summary, 500, '요약'),
      body: str_(d.body, 40000, '본문'),
      region: oneOf_(d.region, TAXONOMY.REGIONS, '지역', true),
      schoolLevel: oneOf_(d.schoolLevel, TAXONOMY.SCHOOL_LEVELS, '학교급', true),
      subject: oneOf_(d.subject, TAXONOMY.SUBJECTS, '교과', true),
      tags: tags.join(','),
      visibility: oneOf_(d.visibility || 'public', ['public', 'members', 'private'], '공개 범위'),
      featured: d.featured ? 'Y' : '',
      attachmentIds: ids.join(',')
    },
    resource: {
      sourceOrg: str_(r.sourceOrg, 200, '발행기관'), sourceUrl: url_(r.sourceUrl, '출처 URL'), year: year,
      issuedAt: date_(r.issuedAt, '발행일'), verifiedAt: date_(r.verifiedAt, '최종 확인일'),
      license: str_(r.license, 200, '이용 조건'), revision: str_(r.revision, 50, '버전 표기'),
      status: oneOf_(r.status || 'current', ['current', 'superseded'], '버전 상태')
    }
  };
}

function savePost_(d, user, isNew) {
  requireRole_(user, 'member');
  var v = validatePost_(d, user);
  var status = String(d.status || 'draft');
  if (hasRole_(user, 'editor')) oneOf_(status, POST_STATUSES, '상태');
  else if (MEMBER_STATUSES.indexOf(status) < 0) throw err_('FORBIDDEN', '회원은 임시저장 또는 제출만 할 수 있습니다.');
  // 회원은 추천 지정 불가
  if (!hasRole_(user, 'editor')) v.post.featured = '';

  return withLock_(function () {
    var now = nowIso_();
    var post;
    if (isNew) {
      post = Object.assign({ id: uuid_(), authorId: user.id, authorName: user.displayName, status: status, reviewNote: '',
        publishedAt: status === 'published' ? now : '', createdAt: now, updatedAt: now, deletedAt: '', version: 1 }, v.post);
      syncFiles_(splitList_(v.post.attachmentIds), v.post.visibility);
      insert_('Posts', post);
    } else {
      var cur = findBy_('Posts', 'id', String(d.id || ''));
      if (!cur || cur.deletedAt) throw err_('NOT_FOUND', '수정할 콘텐츠를 찾을 수 없습니다.');
      if (!canEditPost_(cur, user)) throw err_('FORBIDDEN', '이 콘텐츠를 수정할 권한이 없습니다.');
      if (Number(d.baseVersion) !== Number(cur.version)) throw err_('CONFLICT', '다른 사람이 먼저 수정했습니다. 최신 내용을 다시 불러온 뒤 수정해 주세요.');
      var patch = Object.assign({}, v.post, { status: status, updatedAt: now, version: Number(cur.version) + 1 });
      if (status === 'published' && !cur.publishedAt) patch.publishedAt = now;
      syncFiles_(splitList_(v.post.attachmentIds), v.post.visibility);
      post = update_('Posts', cur.id, patch);
    }
    var r = findBy_('Resources', 'postId', post.id);
    var rr = Object.assign({ postId: post.id, region: v.post.region, fileId: '', visibility: v.post.visibility }, v.resource);
    if (r) update_('Resources', r.id, rr); else insert_('Resources', Object.assign({ id: uuid_() }, rr));
    audit_(user, isNew ? 'post.create' : 'post.update', 'Post', post.id, 'ok', status + ' v' + post.version);
    return { id: post.id, version: post.version, status: post.status };
  });
}

function reviewPost_(d, user) {
  requireRole_(user, 'editor');
  var status = oneOf_(d.status, ['review', 'published', 'rejected', 'archived'], '상태');
  var note = str_(d.note, 1000, '반려 사유', status === 'rejected');
  return withLock_(function () {
    var cur = findBy_('Posts', 'id', String(d.id || ''));
    if (!cur || cur.deletedAt) throw err_('NOT_FOUND', '콘텐츠를 찾을 수 없습니다.');
    var now = nowIso_();
    var patch = { status: status, updatedAt: now, version: Number(cur.version) + 1 };
    if (status === 'rejected') patch.reviewNote = note;
    if (status === 'published' && !cur.publishedAt) patch.publishedAt = now;
    var p = update_('Posts', cur.id, patch);
    audit_(user, 'post.review', 'Post', cur.id, 'ok', cur.status + '→' + status);
    return { id: p.id, status: p.status, version: p.version };
  });
}

function deletePost_(d, user) {
  requireRole_(user, 'member');
  return withLock_(function () {
    var cur = findBy_('Posts', 'id', String(d.id || ''));
    if (!cur || cur.deletedAt) throw err_('NOT_FOUND', '콘텐츠를 찾을 수 없습니다.');
    if (!canEditPost_(cur, user)) throw err_('FORBIDDEN', '이 콘텐츠를 삭제할 권한이 없습니다.');
    update_('Posts', cur.id, { deletedAt: nowIso_(), updatedAt: nowIso_(), version: Number(cur.version) + 1 });
    audit_(user, 'post.delete', 'Post', cur.id, 'ok', '논리 삭제');
    return { id: cur.id, deleted: true };
  });
}

function adminListPosts_(d, user) {
  requireRole_(user, 'member');
  var editor = hasRole_(user, 'editor');
  var q = norm_(d.q);
  var list = rows_('Posts').filter(function (p) {
    if (p.deletedAt) return false;
    if (!editor && p.authorId !== user.id) return false;
    if (d.status && p.status !== d.status) return false;
    if (q && norm_(p.title + ' ' + p.summary + ' ' + p.tags).indexOf(q) < 0) return false;
    return true;
  }).sort(function (a, b) { return String(b.updatedAt).localeCompare(String(a.updatedAt)); });
  return paginate_(list, d, function (p) {
    return { id: p.id, title: p.title, categoryId: p.categoryId, status: p.status, visibility: p.visibility, updatedAt: p.updatedAt, authorName: p.authorName, version: p.version };
  });
}

function adminGetPost_(d, user) {
  requireRole_(user, 'member');
  var p = findBy_('Posts', 'id', String(d.id || ''));
  if (!p || p.deletedAt) throw err_('NOT_FOUND', '콘텐츠를 찾을 수 없습니다.');
  if (!hasRole_(user, 'editor') && p.authorId !== user.id) throw err_('FORBIDDEN', '이 콘텐츠를 볼 권한이 없습니다.');
  var res = resourceMap_(), files = fileMap_();
  var o = toPublicPost_(p, res, files, true, true);
  o.reviewNote = p.reviewNote;
  o.attachments = splitList_(p.attachmentIds).map(function (id) { return fileOut_(files[id], true); }).filter(Boolean);
  return o;
}

/* ---------------- 파일 업로드 ---------------- */
var UPLOAD_TYPES = {
  pdf: ['application/pdf'], hwp: ['application/x-hwp', 'application/haansofthwp', 'application/vnd.hancom.hwp', 'application/octet-stream'],
  hwpx: ['application/hwp+zip', 'application/vnd.hancom.hwpx', 'application/octet-stream', 'application/zip'],
  doc: ['application/msword'], docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xls: ['application/vnd.ms-excel'], xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ppt: ['application/vnd.ms-powerpoint'], pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  png: ['image/png'], jpg: ['image/jpeg'], jpeg: ['image/jpeg'], zip: ['application/zip', 'application/x-zip-compressed']
};
var UPLOAD_MAX = 10 * 1024 * 1024;

function uploadFile_(d, user) {
  requireRole_(user, 'member');
  var name = str_(d.name, 150, '파일 이름', true).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_');
  var ext = (name.split('.').pop() || '').toLowerCase();
  var mimeList = UPLOAD_TYPES[ext];
  if (!mimeList) throw err_('VALIDATION', '올릴 수 없는 파일 형식입니다. (pdf, hwp, hwpx, doc(x), xls(x), ppt(x), png, jpg, zip)');
  var mime = String(d.mimeType || 'application/octet-stream');
  if (mimeList.indexOf(mime) < 0 && mime !== 'application/octet-stream') throw err_('VALIDATION', '파일 형식과 확장자가 맞지 않습니다.');
  var b64 = String(d.base64 || '');
  if (b64.length > Math.ceil(UPLOAD_MAX / 3) * 4 + 8) throw err_('VALIDATION', '10MB 이하 파일만 올릴 수 있습니다.');
  var bytes;
  try { bytes = Utilities.base64Decode(b64); } catch (e) { throw err_('VALIDATION', '파일을 읽지 못했습니다.'); }
  if (!bytes.length || bytes.length > UPLOAD_MAX) throw err_('VALIDATION', '10MB 이하 파일만 올릴 수 있습니다.');
  var visibility = oneOf_(d.visibility || 'public', ['public', 'members', 'private'], '공개 범위');
  var folderId = prop_(visibility === 'public' ? 'PUBLIC_FOLDER_ID' : 'PRIVATE_FOLDER_ID');
  if (!folderId) throw err_('NOT_CONFIGURED', '파일 저장 폴더가 준비되지 않았습니다. 편집기에서 setup()을 실행해 주세요.');
  var file = DriveApp.getFolderById(folderId).createFile(Utilities.newBlob(bytes, mimeList[0], name));
  if (visibility === 'public') {
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
    catch (e) { file.setTrashed(true); throw err_('DRIVE_POLICY', 'Google Drive 정책 때문에 공개 링크를 만들 수 없습니다. Workspace 관리자 설정을 확인해 주세요.'); }
  }
  var rec = { id: uuid_(), ownerId: user.id, driveFileId: file.getId(), name: name, mimeType: mimeList[0], size: bytes.length, visibility: visibility, createdAt: nowIso_() };
  withLock_(function () { insert_('Files', rec); audit_(user, 'file.upload', 'File', rec.id, 'ok', visibility + ' ' + name); });
  return fileOut_(rec, true);
}
