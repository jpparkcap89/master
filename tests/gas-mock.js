// GAS 서비스 모의 객체 — backend/*.gs 를 Node에서 실행해 로직을 검증합니다.
// 실제 Google 서비스와 동작이 100% 같지는 않으므로, 배포 후 실제 환경 점검은 별도로 해야 합니다.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

function createSheetMock(name) {
  const data = []; // 2차원 배열
  const sh = {
    name, data,
    getLastRow: () => data.length,
    getLastColumn: () => data.reduce((m, r) => Math.max(m, r.length), 0),
    getRange(r, c, nr = 1, nc = 1) {
      return {
        getValues() {
          const out = [];
          for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) row.push(((data[r - 1 + i] || [])[c - 1 + j]) ?? ''); out.push(row); }
          return out;
        },
        setValues(vals) {
          vals.forEach((row, i) => { const ri = r - 1 + i; while (data.length <= ri) data.push([]); row.forEach((v, j) => { data[ri][c - 1 + j] = sheetsInput(v); }); });
          return this;
        },
        setValue(v) { while (data.length < r) data.push([]); data[r - 1][c - 1] = sheetsInput(v); return this; },
        setFontWeight() { return this; }
      };
    },
    deleteRow(r) { data.splice(r - 1, 1); },
    setFrozenRows() {}
  };
  return sh;
}
// Google Sheets 입력 규칙 흉내: 앞의 ' 는 텍스트 표시로 사라지고, = 로 시작하면 수식이 됨
function sheetsInput(v) {
  if (typeof v === 'string') {
    if (v.startsWith("'")) return v.slice(1);
    if (v.startsWith('=')) return { FORMULA: v };
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + 'T00:00:00Z'); // 자동 날짜 변환
  }
  return v;
}

function createContext({ clientId = 'test-client', superAdmins = 'admin@example.com', tokens = {} } = {}) {
  const sheets = {};
  const props = { GOOGLE_CLIENT_ID: clientId, SUPER_ADMIN_EMAILS: superAdmins };
  const cacheStore = new Map();
  const files = [];
  const ss = {
    getName: () => '테스트 시트', getId: () => 'ss1',
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = createSheetMock(n))
  };
  const ctx = {
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cacheStore.get(k) ?? null, put: (k, v) => cacheStore.set(k, v), remove: (k) => cacheStore.delete(k) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      computeDigest: (alg, s) => [...crypto.createHash('sha256').update(s, 'utf8').digest()],
      base64EncodeWebSafe: (bytes) => Buffer.from(bytes).toString('base64url'),
      base64Decode: (s) => { if (!/^[A-Za-z0-9+/=]*$/.test(s)) throw new Error('bad'); return [...Buffer.from(s, 'base64')]; },
      base64Encode: (bytes) => Buffer.from(bytes).toString('base64'),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name }),
      formatDate: (d, tz, fmt) => new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(d),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }
    },
    UrlFetchApp: {
      fetch(url) {
        const tok = decodeURIComponent(url.split('id_token=')[1]);
        const c = tokens[tok];
        return { getResponseCode: () => (c ? 200 : 400), getContentText: () => JSON.stringify(c || { error: 'invalid_token' }) };
      }
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'link', PRIVATE: 'private' }, Permission: { VIEW: 'view', EDIT: 'edit' },
      createFolder: (n) => ({ getId: () => 'folder-' + n }),
      getFolderById: (id) => ({ createFile: (blob) => { const f = { id: 'drv-' + files.length, blob, sharing: null, getId() { return this.id; }, setSharing(a) { this.sharing = a; }, setTrashed() {}, getBlob() { return { getBytes: () => this.blob.bytes }; } }; files.push(f); return f; } }),
      getFileById: (id) => files.find((f) => f.id === id) || ({ makeCopy: (n) => ({ getName: () => n, getId: () => 'copy' }) })
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ body: s, setMimeType() { return this; } }) }
  };
  vm.createContext(ctx);
  const dir = path.join(__dirname, '..', 'backend');
  for (const f of ['Taxonomy.gs', 'Code.gs', 'Auth.gs', 'Database.gs', 'Posts.gs', 'Admin.gs']) {
    vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
  }
  // 각 요청은 별도 실행이므로 실행 단위 메모를 비움
  const fresh = () => vm.runInContext('_memo = {}; _ss = null;', ctx);
  return {
    ctx, sheets, props, files, cacheStore,
    get(params) { fresh(); return JSON.parse(ctx.doGet({ parameter: params }).body); },
    post(body) { fresh(); return JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).body); },
    run(code) { fresh(); return vm.runInContext(code, ctx); }
  };
}

module.exports = { createContext };
