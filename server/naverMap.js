// ============================================================
// 네이버 검색 API(지역) — 현장 이름(아파트·주소) → 위치 좌표, 서버 전용
//   네이버 개발자센터(developers.naver.com) 애플리케이션의 Client ID / Secret 은 Vercel 환경변수에만
//     NAVER_CLIENT_ID, NAVER_CLIENT_SECRET   (무료 · 카드 등록 없음, 하루 25,000건)
//   GET https://openapi.naver.com/v1/search/local.json?query=...&display=5
//     응답 items[].mapx / mapy = 경도·위도 × 10,000,000 (WGS84)
//   시험: NAVER_MAP_FAKE=1 이면 네이버에 묻지 않고 정해진 좌표
// ============================================================

const URL_LOCAL = 'https://openapi.naver.com/v1/search/local.json';
const TIMEOUT_MS = 8000;
const CACHE_MS = 24 * 60 * 60 * 1000; // 같은 이름은 하루 동안 기억 (호출 수 절약)
const cache = new Map();

const clientId = () => String(process.env.NAVER_CLIENT_ID || '').trim();
const clientSecret = () => String(process.env.NAVER_CLIENT_SECRET || '').trim();
const fake = () => process.env.NAVER_MAP_FAKE === '1';

export const naverMapConfigured = () => fake() || !!(clientId() && clientSecret());

const plain = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').trim();
const inKorea = (lat, lng) => lat > 32 && lat < 39.5 && lng > 124 && lng < 132.5;

// 찾으면 { lat, lng, name, address }, 못 찾으면 null
export async function naverGeocode(query) {
  const q = String(query || '').trim().slice(0, 100);
  if (!q) return null;
  if (fake()) return { lat: 37.5665, lng: 126.978, name: q, address: '서울 중구 세종대로 110' };
  const hit = cache.get(q);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  if (!naverMapConfigured()) throw Object.assign(new Error('네이버 검색 API 키가 없습니다. Vercel 환경변수 NAVER_CLIENT_ID / NAVER_CLIENT_SECRET 을 확인해 주세요.'), { code: 'NO_KEY' });
  const url = new URL(URL_LOCAL);
  url.searchParams.set('query', q);
  url.searchParams.set('display', '5');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, {
      headers: { 'X-Naver-Client-Id': clientId(), 'X-Naver-Client-Secret': clientSecret(), Accept: 'application/json' },
      redirect: 'manual',
      signal: ctrl.signal,
    });
  } catch (e) {
    throw Object.assign(new Error(e.name === 'AbortError' ? '네이버 응답이 없습니다 (시간 초과).' : `네이버에 연결하지 못했습니다: ${e.message}`), { code: 'NETWORK' });
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 || res.status === 403) throw Object.assign(new Error('네이버 검색 API 인증 실패 — Client ID / Secret 과 사용 API(검색) 설정을 확인해 주세요.'), { code: `HTTP_${res.status}` });
  if (!res.ok) throw Object.assign(new Error(`네이버 검색 오류 (HTTP ${res.status})`), { code: `HTTP_${res.status}` });
  const json = await res.json().catch(() => ({}));
  const item = (json.items || [])
    .map((it) => ({ lat: Number(it.mapy) / 1e7, lng: Number(it.mapx) / 1e7, name: plain(it.title), address: plain(it.roadAddress || it.address) }))
    .find((it) => inKorea(it.lat, it.lng));
  const value = item || null;
  cache.set(q, { at: Date.now(), value });
  if (cache.size > 2000) cache.delete(cache.keys().next().value);
  return value;
}
