/* =========================================================
   API 모듈 (api.js)
   - GAS 웹앱(/exec)과 통신합니다. google.script.run은 쓰지 않습니다.
   - 공개 조회: 사용자 정의 헤더 없는 단순 GET (CORS preflight 없음)
   - 인증·관리: Content-Type text/plain 의 단순 POST, 본문에 Google ID 토큰을 담음
     (쿠키·URL에 토큰을 싣지 않음). 실제 배포 환경에서 반드시 동작을 확인해야 합니다.
   - API_URL이 비어 있으면 예시 데이터(sample-data.json)로 같은 응답 형식을 흉내 냅니다.
   ========================================================= */
(function () {
  'use strict';
  var CFG = window.MT_CONFIG;
  var MT = window.MT = window.MT || {};

  function ApiError(code, message) { this.code = code; this.message = message; }
  ApiError.prototype = Object.create(Error.prototype);
  ApiError.prototype.name = 'ApiError';

  var MESSAGES = {
    NETWORK: '서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.',
    TIMEOUT: '응답이 늦어지고 있습니다. 잠시 후 다시 시도해 주세요.',
    BAD_RESPONSE: '서버 응답을 해석하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    NOT_FOUND: '요청한 자료를 찾을 수 없습니다.'
  };

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new ApiError('TIMEOUT', MESSAGES.TIMEOUT)); }, ms);
      promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }

  function parse(res) {
    return res.text().then(function (txt) {
      var json;
      try { json = JSON.parse(txt); } catch (e) { throw new ApiError('BAD_RESPONSE', MESSAGES.BAD_RESPONSE); }
      if (!json || json.ok !== true) {
        var err = (json && json.error) || {};
        throw new ApiError(err.code || 'UNKNOWN', err.message || '요청을 처리하지 못했습니다.');
      }
      return json.data;
    });
  }

  /* ---------- 공개 조회 캐시(메모리, 짧은 TTL) — 비공개 응답은 저장하지 않음 ---------- */
  var cache = {};
  function cacheKey(action, params) { return action + '?' + new URLSearchParams(params || {}).toString(); }

  function remoteGet(action, params) {
    var qs = new URLSearchParams(Object.assign({ action: action }, clean(params)));
    var key = cacheKey(action, params), hit = cache[key];
    if (hit && Date.now() - hit.t < CFG.CACHE_TTL_MS) return Promise.resolve(hit.v);
    var p = fetch(CFG.API_URL + '?' + qs.toString(), { method: 'GET', redirect: 'follow', credentials: 'omit' })
      .catch(function () { throw new ApiError('NETWORK', MESSAGES.NETWORK); })
      .then(parse)
      .then(function (v) { cache[key] = { t: Date.now(), v: v }; return v; });
    p = withTimeout(p, CFG.REQUEST_TIMEOUT_MS);
    // 첫 페이지 첫 접속 성장 카드가 떠 있으면 자료를 다 받을 때까지 기다리게 알려 줍니다
    return MT.grow && MT.grow.introTrack ? MT.grow.introTrack(p) : p;
  }

  function remotePost(action, payload, idToken, requestId) {
    var body = JSON.stringify({ action: action, idToken: idToken || '', requestId: requestId || uuid(), payload: payload || {} });
    var p = fetch(CFG.API_URL, {
      method: 'POST', redirect: 'follow', credentials: 'omit',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body
    }).catch(function () { throw new ApiError('NETWORK', MESSAGES.NETWORK); }).then(parse);
    p = withTimeout(p, CFG.REQUEST_TIMEOUT_MS * 2);
    // 성장 막대는 관리자 화면에서만(공개 페이지 조회에는 표시하지 않음)
    return MT.grow && document.getElementById('admin-root') ? MT.grow.track(p) : p;
  }

  function clean(params) {
    var out = {};
    Object.keys(params || {}).forEach(function (k) {
      var v = params[k];
      if (v !== undefined && v !== null && v !== '') out[k] = String(v);
    });
    return out;
  }

  /* ---------- 예시 데이터 모드 ---------- */
  var samplePromise = null;
  function sample() {
    if (!samplePromise) {
      samplePromise = fetch(CFG.SAMPLE_DATA_URL).then(function (r) {
        if (!r.ok) throw new ApiError('NETWORK', MESSAGES.NETWORK);
        return r.json();
      }).catch(function (e) { samplePromise = null; throw e instanceof ApiError ? e : new ApiError('NETWORK', MESSAGES.NETWORK); });
    }
    return samplePromise;
  }

  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
  function yearOf(p) { return String((p.resource && p.resource.year) || (p.publishedAt || '').slice(0, 4)); }

  // 백엔드 Posts.gs 의 filterPosts_ 와 같은 규칙을 따릅니다.
  function filterPosts(all, params) {
    var q = norm(params.q);
    var list = all.filter(function (p) {
      if (p.status !== 'published' || p.visibility !== 'public') return false;
      if (params.section && p.section !== params.section) return false;
      if (params.category && p.categoryId !== params.category) return false;
      if (params.region && p.region !== params.region) return false;
      if (params.schoolLevel && p.schoolLevel !== params.schoolLevel) return false;
      if (params.subject && p.subject !== params.subject) return false;
      if (params.year && yearOf(p) !== String(params.year)) return false;
      if (params.tag && (p.tags || []).indexOf(params.tag) < 0) return false;
      if (params.featured && !p.featured) return false;
      if (q) {
        var hay = norm([p.title, p.summary, p.body, (p.tags || []).join(' '), p.authorName, p.resource && p.resource.sourceOrg].join(' '));
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var sort = params.sort || 'latest';
    list.sort(function (a, b) {
      if (sort === 'title') return String(a.title).localeCompare(String(b.title), 'ko');
      var d = String(a.publishedAt).localeCompare(String(b.publishedAt));
      return sort === 'oldest' ? d : -d;
    });
    return list;
  }

  function paginate(list, params) {
    var size = Math.min(Math.max(parseInt(params.pageSize, 10) || CFG.PAGE_SIZE, 1), 30);
    var total = list.length, pages = Math.max(1, Math.ceil(total / size));
    var page = Math.min(Math.max(parseInt(params.page, 10) || 1, 1), pages);
    return { items: list.slice((page - 1) * size, page * size).map(toListItem), total: total, page: page, pageSize: size, totalPages: pages };
  }
  function toListItem(p) { var o = Object.assign({}, p); delete o.body; return o; }

  var sampleHandlers = {
    getSettings: function (d) { return d.settings; },
    listPosts: function (d, params) { return paginate(filterPosts(d.posts, params), params); },
    search: function (d, params) { return paginate(filterPosts(d.posts, params), params); },
    getPost: function (d, params) {
      var p = d.posts.filter(function (x) { return x.id === params.id && x.status === 'published' && x.visibility === 'public'; })[0];
      if (!p) throw new ApiError('NOT_FOUND', MESSAGES.NOT_FOUND);
      var related = filterPosts(d.posts, { category: p.categoryId }).filter(function (x) { return x.id !== p.id; }).slice(0, 4).map(toListItem);
      return { post: p, related: related };
    },
    listEvents: function (d, params) {
      var from = params.from || new Date().toISOString().slice(0, 10);
      var list = d.events.filter(function (e) { return e.status === 'published' && String(e.endAt || e.startAt).slice(0, 10) >= from; })
        .filter(function (e) { return !params.region || e.region === params.region; })
        .sort(function (a, b) { return String(a.startAt).localeCompare(String(b.startAt)); });
      var size = Math.min(parseInt(params.pageSize, 10) || 20, 50);
      return { items: list.slice(0, size), total: list.length };
    },
    listStatistics: function (d) {
      return { items: d.statistics.filter(function (s) { return s.sourceUrl && s.verifiedAt; }) };
    },
    listProfiles: function (d) {
      return { items: (d.profiles || []).filter(function (p) { return p.visibility === 'public' && p.consentAt; }), total: 0 };
    }
  };

  function sampleGet(action, params) {
    return sample().then(function (d) {
      var h = sampleHandlers[action];
      if (!h) throw new ApiError('BAD_REQUEST', '지원하지 않는 요청입니다.');
      return h(d, params || {});
    });
  }

  MT.ApiError = ApiError;
  MT.api = {
    isLive: function () { return !!CFG.API_URL; },
    get: function (action, params) { return CFG.API_URL ? remoteGet(action, params) : sampleGet(action, params); },
    post: function (action, payload, idToken, requestId) {
      if (!CFG.API_URL) return Promise.reject(new ApiError('NOT_CONFIGURED', 'API 주소가 설정되지 않아 저장할 수 없습니다. assets/js/config.js 의 API_URL을 설정해 주세요.'));
      return remotePost(action, payload, idToken, requestId);
    },
    clearCache: function () { cache = {}; },
    uuid: uuid
  };
})();
