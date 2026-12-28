/**
 * 분류 체계 (Taxonomy.gs) — 자동 생성 파일입니다. 직접 고치지 마세요.
 * 원본: assets/js/taxonomy.js → node tools/build-pages.mjs 실행 시 다시 만들어집니다.
 */
var TAXONOMY = {
 "SECTIONS": [
  {
   "key": "about",
   "page": "about.html",
   "title": "수석교사 소개",
   "emoji": "🏫",
   "eyebrow": "ABOUT",
   "desc": "수석교사 제도가 왜 생겼고, 학교에서 어떤 역할을 하는지 공식 자료를 바탕으로 안내합니다.",
   "cats": [
    {
     "id": "about.history",
     "slug": "history",
     "name": "제도 도입 배경·역사"
    },
    {
     "id": "about.role",
     "slug": "role",
     "name": "역할과 책무"
    },
    {
     "id": "about.compare",
     "slug": "compare",
     "name": "교장·교감과 역할 비교"
    },
    {
     "id": "about.law",
     "slug": "law",
     "name": "관련 법령"
    },
    {
     "id": "about.faq",
     "slug": "faq",
     "name": "제도 FAQ"
    },
    {
     "id": "about.status",
     "slug": "status",
     "name": "연도별 현황"
    }
   ]
  },
  {
   "key": "teachers",
   "optional": true,
   "page": "teachers.html",
   "title": "전국 수석교사",
   "emoji": "🗺️",
   "eyebrow": "NETWORK",
   "desc": "17개 시·도의 수석교사와 지역 협의회, 연구 성과를 한곳에서 찾아봅니다.",
   "cats": [
    {
     "id": "teachers.regions",
     "slug": "regions",
     "name": "17개 시·도별 현황"
    },
    {
     "id": "teachers.find",
     "slug": "find",
     "name": "수석교사 찾기"
    },
    {
     "id": "teachers.profiles",
     "slug": "profiles",
     "name": "수석교사 프로필"
    },
    {
     "id": "teachers.councils",
     "slug": "councils",
     "name": "지역 협의회"
    },
    {
     "id": "teachers.monthly",
     "slug": "monthly",
     "name": "이달의 수석교사"
    },
    {
     "id": "teachers.works",
     "slug": "works",
     "name": "저서·연구 성과"
    }
   ]
  },
  {
   "key": "lessons",
   "page": "lessons.html",
   "title": "수업 나눔",
   "emoji": "📚",
   "eyebrow": "TEACHING",
   "desc": "학년·교과별 수업 사례와 지도안·활동지·영상을 나눕니다.",
   "cats": [
    {
     "id": "lessons.inquiry",
     "slug": "inquiry",
     "name": "질문 중심 탐구"
    },
    {
     "id": "lessons.student",
     "slug": "student",
     "name": "학생 활동 중심 수업"
    },
    {
     "id": "lessons.concept",
     "slug": "concept",
     "name": "개념 기반 탐구"
    },
    {
     "id": "lessons.assessment",
     "slug": "assessment",
     "name": "과정 중심 평가"
    },
    {
     "id": "lessons.reflection",
     "slug": "reflection",
     "name": "배움 성찰"
    },
    {
     "id": "lessons.materials",
     "slug": "materials",
     "name": "지도안·활동지·영상"
    }
   ]
  },
  {
   "key": "growth",
   "page": "growth.html",
   "title": "교사 성장 지원",
   "emoji": "🌱",
   "eyebrow": "GROWTH",
   "desc": "수업 컨설팅과 멘토링으로 동료 교사의 성장을 곁에서 돕습니다.",
   "cats": [
    {
     "id": "growth.consulting",
     "slug": "consulting",
     "name": "수업 컨설팅"
    },
    {
     "id": "growth.feedback",
     "slug": "feedback",
     "name": "지도안 피드백"
    },
    {
     "id": "growth.mentoring",
     "slug": "mentoring",
     "name": "신규·저경력 교사 멘토링"
    },
    {
     "id": "growth.classroom",
     "slug": "classroom",
     "name": "학급 운영 고민"
    },
    {
     "id": "growth.plc",
     "slug": "plc",
     "name": "전문적 학습공동체"
    },
    {
     "id": "growth.stories",
     "slug": "stories",
     "name": "성장 이야기"
    }
   ]
  },
  {
   "key": "research",
   "optional": true,
   "page": "research.html",
   "title": "교육 연구",
   "emoji": "🔬",
   "eyebrow": "RESEARCH",
   "desc": "수업과 평가를 바꾸는 연구 보고서, 논문, 주간 연구 브리핑을 모읍니다.",
   "cats": [
    {
     "id": "research.reports",
     "slug": "reports",
     "name": "연구 보고서"
    },
    {
     "id": "research.schools",
     "slug": "schools",
     "name": "연구학교 지원 사례"
    },
    {
     "id": "research.curriculum",
     "slug": "curriculum",
     "name": "교육과정·수업·평가"
    },
    {
     "id": "research.papers",
     "slug": "papers",
     "name": "국내외 논문"
    },
    {
     "id": "research.briefing",
     "slug": "briefing",
     "name": "주간 연구 브리핑"
    },
    {
     "id": "research.books",
     "slug": "books",
     "name": "추천 도서"
    }
   ]
  },
  {
   "key": "future",
   "optional": true,
   "page": "future.html",
   "title": "미래교육",
   "emoji": "🤖",
   "eyebrow": "FUTURE",
   "desc": "AI·디지털 수업 사례와 교사가 직접 만든 교육용 도구를 소개합니다.",
   "cats": [
    {
     "id": "future.ai",
     "slug": "ai",
     "name": "AI·디지털 교육 사례"
    },
    {
     "id": "future.prompts",
     "slug": "prompts",
     "name": "프롬프트"
    },
    {
     "id": "future.webapps",
     "slug": "webapps",
     "name": "교육용 웹앱"
    },
    {
     "id": "future.vibe",
     "slug": "vibe",
     "name": "바이브 코딩"
    },
    {
     "id": "future.tools",
     "slug": "tools",
     "name": "업무경감 도구"
    },
    {
     "id": "future.digital-assessment",
     "slug": "digital-assessment",
     "name": "디지털 평가"
    },
    {
     "id": "future.lab",
     "slug": "lab",
     "name": "디지털 교육 LAB"
    }
   ]
  },
  {
   "key": "become",
   "page": "become.html",
   "title": "수석교사 되기",
   "emoji": "🧭",
   "eyebrow": "PATHWAY",
   "desc": "지원 자격부터 선발, 자격연수, 재심사까지 수석교사의 길을 안내합니다.",
   "cats": [
    {
     "id": "become.eligibility",
     "slug": "eligibility",
     "name": "지원 자격"
    },
    {
     "id": "become.notices",
     "slug": "notices",
     "name": "시·도별 선발 공고"
    },
    {
     "id": "become.process",
     "slug": "process",
     "name": "선발 과정"
    },
    {
     "id": "become.training",
     "slug": "training",
     "name": "자격연수"
    },
    {
     "id": "become.advice",
     "slug": "advice",
     "name": "현직 교사 조언"
    },
    {
     "id": "become.review",
     "slug": "review",
     "name": "재심사·업적평가"
    },
    {
     "id": "become.portfolio",
     "slug": "portfolio",
     "name": "포트폴리오"
    }
   ]
  },
  {
   "key": "community",
   "optional": true,
   "page": "community.html",
   "title": "소통과 나눔",
   "emoji": "💬",
   "eyebrow": "COMMUNITY",
   "desc": "공지사항과 전국 행사·연수 일정, 지역 소식을 전합니다.",
   "cats": [
    {
     "id": "community.notice",
     "slug": "notice",
     "name": "공지사항"
    },
    {
     "id": "community.calendar",
     "slug": "calendar",
     "name": "행사·연수 캘린더"
    },
    {
     "id": "community.local",
     "slug": "local",
     "name": "지역 소식"
    },
    {
     "id": "community.joint",
     "slug": "joint",
     "name": "공동 연구"
    },
    {
     "id": "community.policy",
     "slug": "policy",
     "name": "정책 제안"
    },
    {
     "id": "community.gallery",
     "slug": "gallery",
     "name": "갤러리"
    },
    {
     "id": "community.archive",
     "slug": "archive",
     "name": "자료실"
    }
   ]
  }
 ],
 "REGIONS": [
  "전국",
  "서울",
  "부산",
  "대구",
  "인천",
  "광주",
  "대전",
  "울산",
  "세종",
  "경기",
  "강원",
  "충북",
  "충남",
  "전북",
  "전남",
  "경북",
  "경남",
  "제주"
 ],
 "SCHOOL_LEVELS": [
  "유치원",
  "초등학교",
  "중학교",
  "고등학교",
  "특수학교",
  "학교급 공통"
 ],
 "SUBJECTS": [
  "국어",
  "수학",
  "사회",
  "역사",
  "도덕",
  "과학",
  "영어",
  "제2외국어",
  "체육",
  "음악",
  "미술",
  "기술·가정",
  "실과",
  "정보",
  "통합교과",
  "창의적 체험활동",
  "진로",
  "보건",
  "특수교육",
  "교과 공통"
 ]
};

function categoryById_(id) {
  for (var i = 0; i < TAXONOMY.SECTIONS.length; i++) {
    var cats = TAXONOMY.SECTIONS[i].cats;
    for (var j = 0; j < cats.length; j++) if (cats[j].id === id) return cats[j];
  }
  return null;
}
