/* =========================================================
   분류 체계 (메뉴·카테고리·필터 값)
   - 브라우저: window.MT_TAXONOMY
   - Node(페이지 생성기, 테스트): module.exports
   - GAS 백엔드의 Categories 초기값과 ID가 같아야 합니다(backend/Taxonomy.gs).
   ========================================================= */
(function (root) {
  'use strict';
  // optional: 올라온 자료가 있을 때만 메뉴에 나타나는 항목(빈 '준비 중' 화면으로 안내하지 않기 위함)
  var SECTIONS = [
    { key: 'about', page: 'about.html', title: '수석교사 소개', emoji: '🏫', eyebrow: 'ABOUT',
      desc: '수석교사 제도가 왜 생겼고, 학교에서 어떤 역할을 하는지 공식 자료를 바탕으로 안내합니다.',
      cats: [['history', '제도 도입 배경·역사'], ['role', '역할과 책무'], ['compare', '교장·교감과 역할 비교'], ['law', '관련 법령'], ['faq', '제도 FAQ'], ['status', '연도별 현황']] },
    { key: 'teachers', optional: true, page: 'teachers.html', title: '전국 수석교사', emoji: '🗺️', eyebrow: 'NETWORK',
      desc: '17개 시·도의 수석교사와 지역 협의회, 연구 성과를 한곳에서 찾아봅니다.',
      cats: [['regions', '17개 시·도별 현황'], ['find', '수석교사 찾기'], ['profiles', '수석교사 프로필'], ['councils', '지역 협의회'], ['monthly', '이달의 수석교사'], ['works', '저서·연구 성과']] },
    { key: 'lessons', page: 'lessons.html', title: '수업 나눔', emoji: '📚', eyebrow: 'TEACHING',
      desc: '학년·교과별 수업 사례와 지도안·활동지·영상을 나눕니다.',
      cats: [['inquiry', '질문 중심 탐구'], ['student', '학생 활동 중심 수업'], ['concept', '개념 기반 탐구'], ['assessment', '과정 중심 평가'], ['reflection', '배움 성찰'], ['materials', '지도안·활동지·영상']] },
    { key: 'growth', page: 'growth.html', title: '교사 성장 지원', emoji: '🌱', eyebrow: 'GROWTH',
      desc: '수업 컨설팅과 멘토링으로 동료 교사의 성장을 곁에서 돕습니다.',
      cats: [['consulting', '수업 컨설팅'], ['feedback', '지도안 피드백'], ['mentoring', '신규·저경력 교사 멘토링'], ['classroom', '학급 운영 고민'], ['plc', '전문적 학습공동체'], ['stories', '성장 이야기']] },
    { key: 'research', optional: true, page: 'research.html', title: '교육 연구', emoji: '🔬', eyebrow: 'RESEARCH',
      desc: '수업과 평가를 바꾸는 연구 보고서, 논문, 주간 연구 브리핑을 모읍니다.',
      cats: [['reports', '연구 보고서'], ['schools', '연구학교 지원 사례'], ['curriculum', '교육과정·수업·평가'], ['papers', '국내외 논문'], ['briefing', '주간 연구 브리핑'], ['books', '추천 도서']] },
    { key: 'future', optional: true, page: 'future.html', title: '미래교육', emoji: '🤖', eyebrow: 'FUTURE',
      desc: 'AI·디지털 수업 사례와 교사가 직접 만든 교육용 도구를 소개합니다.',
      cats: [['ai', 'AI·디지털 교육 사례'], ['prompts', '프롬프트'], ['webapps', '교육용 웹앱'], ['vibe', '바이브 코딩'], ['tools', '업무경감 도구'], ['digital-assessment', '디지털 평가'], ['lab', '디지털 교육 LAB']] },
    { key: 'become', page: 'become.html', title: '수석교사 되기', emoji: '🧭', eyebrow: 'PATHWAY',
      desc: '지원 자격부터 선발, 자격연수, 재심사까지 수석교사의 길을 안내합니다.',
      cats: [['eligibility', '지원 자격'], ['notices', '시·도별 선발 공고'], ['process', '선발 과정'], ['training', '자격연수'], ['advice', '현직 교사 조언'], ['review', '재심사·업적평가'], ['portfolio', '포트폴리오']] },
    { key: 'community', optional: true, page: 'community.html', title: '소통과 나눔', emoji: '💬', eyebrow: 'COMMUNITY',
      desc: '공지사항과 전국 행사·연수 일정, 지역 소식을 전합니다.',
      cats: [['notice', '공지사항'], ['calendar', '행사·연수 캘린더'], ['local', '지역 소식'], ['joint', '공동 연구'], ['policy', '정책 제안'], ['gallery', '갤러리'], ['archive', '자료실']] }
  ];
  SECTIONS.forEach(function (s) {
    s.cats = s.cats.map(function (c) { return { id: s.key + '.' + c[0], slug: c[0], name: c[1] }; });
  });

  var REGIONS = ['전국', '서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
  var SCHOOL_LEVELS = ['유치원', '초등학교', '중학교', '고등학교', '특수학교', '학교급 공통'];
  var SUBJECTS = ['국어', '수학', '사회', '역사', '도덕', '과학', '영어', '제2외국어', '체육', '음악', '미술', '기술·가정', '실과', '정보', '통합교과', '창의적 체험활동', '진로', '보건', '특수교육', '교과 공통'];
  var TYPES = { post: '게시글', resource: '자료', notice: '공지', briefing: '브리핑', case: '사례' };
  var STATUSES = { draft: '임시저장', submitted: '제출', review: '심사 중', published: '게시', rejected: '반려', archived: '보관' };
  var TONES = ['mint', 'peach', 'lavender', 'blue'];

  function section(key) { for (var i = 0; i < SECTIONS.length; i++) if (SECTIONS[i].key === key) return SECTIONS[i]; return null; }
  function category(id) {
    if (!id) return null;
    var s = section(String(id).split('.')[0]);
    if (!s) return null;
    for (var i = 0; i < s.cats.length; i++) if (s.cats[i].id === id) return s.cats[i];
    return null;
  }

  var api = { SECTIONS: SECTIONS, REGIONS: REGIONS, SCHOOL_LEVELS: SCHOOL_LEVELS, SUBJECTS: SUBJECTS, TYPES: TYPES, STATUSES: STATUSES, TONES: TONES, section: section, category: category };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MT_TAXONOMY = api;
})(this);
