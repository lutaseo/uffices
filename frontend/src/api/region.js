// [신화탄성] 일정 지역 구분 (기능 regionSort): 현장 주소로 서울 · 인천 · 경기남부 · 경기북부 … 를 정해
//   일정관리·기사모바일에서 날짜 → 지역 → 시간 순으로 정렬합니다.
//   경기북부 = 경기도 북부청 관할 10개 시·군, 나머지 경기 시·군은 경기남부.

const GG_NORTH = ['고양', '의정부', '남양주', '파주', '구리', '양주', '포천', '동두천', '가평', '연천'];
const GG_SOUTH = [
  '수원', '성남', '용인', '부천', '화성', '안산', '안양', '평택', '시흥', '김포', '광명', '군포',
  '하남', '오산', '이천', '안성', '의왕', '양평', '여주', '과천', '광주',
];
// 경기 외 시·도 (주소 앞머리 또는 '○○시' 로 판단)
const OTHER_SIDO = [
  ['서울', /서울/],
  ['인천', /인천/],
  ['강원', /강원/],
  ['충북', /충북|충청북/],
  ['충남', /충남|충청남/],
  ['대전', /대전/],
  ['세종', /세종(특별자치)?시/],
  ['전북', /전북|전라북/],
  ['전남', /전남|전라남/],
  ['광주', /광주광역시|광주\s*(광산|서|북|남|동)구/],
  ['대구', /대구/],
  ['경북', /경북|경상북/],
  ['경남', /경남|경상남/],
  ['울산', /울산/],
  ['부산', /부산/],
  ['제주', /제주/],
];

// 시·군 이름 없이 동네·신도시 이름만 쓴 현장 (아파트 이름에 흔히 들어감)
const TOWNS = [
  ['인천', ['송도', '청라', '검단', '영종', '루원']],
  ['경기북부', ['일산', '운정', '다산', '별내', '삼송', '지축', '향동', '옥정', '왕숙', '갈매', '평내', '호평', '퇴계원', '진접']],
  ['경기남부', ['동탄', '분당', '판교', '광교', '위례', '미사', '감일', '평촌', '산본', '봉담', '향남', '영통', '수지', '기흥', '죽전', '동백', '배곧', '한강신도시', '풍무', '운양', '구래']],
];

export const REGION_ORDER = ['서울', '인천', '경기남부', '경기북부', '강원', '충북', '충남', '대전', '세종', '전북', '전남', '광주', '대구', '경북', '경남', '울산', '부산', '제주'];
export const NO_REGION = '지역 미확인';

const has = (t, name) => new RegExp(`(^|[\\s,(])${name}(시|군|$|[\\s,)])`).test(t);

// 주소·아파트 이름 글자로 지역 이름 (모르면 '')
export function regionOfText(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const gg = /경기/.test(t);
  // '광주'는 경기 광주시와 광주광역시가 겹쳐서 광역시 표시를 먼저 봄
  if (!gg) {
    const other = OTHER_SIDO.find(([, re]) => re.test(t));
    if (other) return other[0];
  }
  if (GG_NORTH.some((n) => has(t, n))) return '경기북부';
  if (GG_SOUTH.some((n) => (n === '광주' ? gg && has(t, n) : has(t, n)))) return '경기남부';
  if (gg) return '경기남부'; // 시·군을 못 찾은 경기 주소는 남부로
  const town = TOWNS.find(([, names]) => names.some((n) => t.includes(n)));
  return town ? town[0] : '';
}

// 계약 현장 지역: 현장 글자 → 아파트관리의 시·도/시·군·구 순으로 찾음
export function regionOfContract(db, c) {
  const fromText = regionOfText(c.aptName);
  if (fromText) return fromText;
  const key = (s) => String(s || '').replace(/\s+/g, '');
  const name = key(c.aptName);
  if (!name) return NO_REGION;
  const apt = (db.apartments || []).find((a) => a.companyId === c.companyId && key(a.name) === name && (a.sido || a.sigungu));
  return (apt && regionOfText(`${apt.sido || ''} ${apt.sigungu || ''}`)) || NO_REGION;
}

const rank = (r) => {
  const i = REGION_ORDER.indexOf(r);
  return i < 0 ? REGION_ORDER.length : i;
};

// 날짜 → 지역 → 시간 순
export const byDateRegionTime = (a, b) =>
  a.date.localeCompare(b.date) || rank(a.region) - rank(b.region) || (a.time || '').localeCompare(b.time || '');
