// ============================================================
// 지도 · 내비 (기능 naverNavi): 현장 이름 → 위치 좌표 → 네이버지도 앱 길안내 바로 시작
//   좌표 찾기는 서버만 (네이버 키는 서버 환경변수에만) — 데모 모드·키 없음이면 configured: false
// ============================================================
import { mapsGateway } from './runtime.js';
import { ApiError, requireFeature, session } from './core.js';

export const maps = {
  // 로그인한 직원·기사 누구나 (현장 길안내용) — 업체 기능이 꺼져 있으면 막음
  async naviTarget(query) {
    const { db, user } = await session();
    requireFeature(db, user, 'naverNavi');
    const q = String(query || '').replace(/\s*\([^)]*\)\s*$/, '').trim().slice(0, 100);
    if (!q) throw new ApiError('현장 이름이 없습니다.');
    const gw = mapsGateway();
    if (!gw || !gw.configured()) return { configured: false, found: false };
    try {
      const hit = await gw.geocode(q);
      return hit ? { configured: true, found: true, ...hit } : { configured: true, found: false };
    } catch (e) {
      return { configured: true, found: false, error: e.message };
    }
  },
};
