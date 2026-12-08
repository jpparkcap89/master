/* =========================================================
   공개 설정 (config.js)
   - 이 파일은 GitHub에 공개됩니다. 비밀값(관리자 비밀번호, API 키, 시트 ID 등)을 절대 넣지 마세요.
   - API_URL: GAS 웹앱을 "배포"한 뒤 받은 /exec 주소. 테스트용 /dev 주소는 쓰지 않습니다.
   - GOOGLE_CLIENT_ID: Google Cloud에서 만든 OAuth 웹 클라이언트 ID(공개값). 관리자 로그인에 사용합니다.
   - API_URL이 비어 있으면 assets/data/sample-data.json의 "예시 데이터"로 화면을 보여 줍니다.
   ========================================================= */
(function () {
  'use strict';
  var script = document.currentScript;
  // config.js 위치에서 사이트 루트 경로를 계산합니다(사용자 도메인·하위 경로 배포 모두 지원).
  var base = script ? script.src.replace(/assets\/js\/config\.js(\?.*)?$/, '') : '/';

  window.MT_CONFIG = {
    SITE_NAME: '대한민국 수석교사',
    SITE_URL: 'https://www.masterteacher.kr',
    BASE: base,
    API_URL: 'https://script.google.com/macros/s/AKfycbwny-M8NOdvmbBxfMhX3c25oQedzIN1DalJca19zfK0UMz34xbVEMe9a-5WOZBBZWKa/exec',
    GOOGLE_CLIENT_ID: '',     // 예: '1234-abcd.apps.googleusercontent.com'
    SAMPLE_DATA_URL: base + 'assets/data/sample-data.json',
    PAGE_SIZE: 12,
    CACHE_TTL_MS: 60 * 1000,
    REQUEST_TIMEOUT_MS: 20000
  };
})();
