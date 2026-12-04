import React from 'react';
import { currentHasFeature } from '../constants.js';

// [지도] 버튼: 현장 이름(아파트·주소)으로 카카오맵을 엶 — 휴대폰은 카카오맵 앱, 없으면 웹 지도 (비용·키 없음)
// [티맵] 버튼 (기능 tmapLink): 휴대폰에서 티맵 앱으로 같은 이름 검색 → 바로 길안내 (PC 에는 안 보임)
//   안드로이드: 앱이 없으면 플레이스토어로 / 아이폰: 앱이 없으면 잠시 뒤 앱스토어로
//   name: 아파트 이름 또는 도로명 주소 (동·호는 빼야 검색이 잘 됨)
const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent || '');
const isAndroid = () => /Android/i.test(ua());
const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) || (/Macintosh/i.test(ua()) && typeof document !== 'undefined' && 'ontouchend' in document);
const TMAP_APPSTORE = 'https://apps.apple.com/kr/app/id431589174';

export const tmapHref = (q) =>
  isAndroid()
    ? `intent://search?name=${encodeURIComponent(q)}#Intent;scheme=tmap;package=com.skt.tmap.ku;end`
    : `tmap://search?name=${encodeURIComponent(q)}`;

function openTmapIOS(e, q) {
  e.preventDefault();
  const started = Date.now();
  const timer = setTimeout(() => {
    // 앱이 열렸으면 화면이 가려져 이 시점엔 숨김 상태 → 앱스토어로 안 감
    if (document.visibilityState === 'visible' && Date.now() - started < 2500) window.location.href = TMAP_APPSTORE;
  }, 1500);
  const stop = () => {
    if (document.visibilityState === 'hidden') clearTimeout(timer);
  };
  document.addEventListener('visibilitychange', stop, { once: true });
  window.location.href = tmapHref(q);
}

export default function MapLink({ name }) {
  const q = String(name || '').replace(/\s*\([^)]*\)\s*$/, '').trim(); // 끝의 (동네, 건물명) 덧붙임은 빼고 검색
  if (!q) return null;
  const kakao = currentHasFeature('addressMap');
  const tmap = currentHasFeature('tmapLink') && (isAndroid() || isIOS());
  if (!kakao && !tmap) return null;
  return (
    <>
      {kakao && (
        <a className="btn-map" href={`https://map.kakao.com/link/search/${encodeURIComponent(q)}`} target="_blank" rel="noreferrer" title="카카오맵에서 위치 · 길찾기">
          🗺 지도
        </a>
      )}
      {tmap && (
        <a className="btn-map btn-tmap" href={tmapHref(q)} onClick={isIOS() ? (e) => openTmapIOS(e, q) : undefined} title="티맵 앱으로 길안내">
          🚗 티맵
        </a>
      )}
    </>
  );
}
