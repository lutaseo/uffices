import React, { useEffect, useState } from 'react';
import { currentHasFeature } from '../constants.js';
import { maps } from '../api/index.js';

// [지도] 버튼: 현장 이름(아파트·주소)으로 지도·내비를 엶 (비용·키 없음)
//   기능 mapChooser 켜짐: [지도]를 누르면 카카오맵 / 네이버지도 / 티맵(휴대폰) 중 골라서 열기
//   꺼짐: 예전처럼 [지도]=카카오맵 + 휴대폰이면 [티맵] 버튼 따로 (기능 tmapLink)
//   휴대폰은 앱이 있으면 앱으로, 없으면 안드로이드는 플레이스토어 / 아이폰은 잠시 뒤 앱스토어로
//   name: 아파트 이름 또는 도로명 주소 (동·호는 빼야 검색이 잘 됨)
const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent || '');
const isAndroid = () => /Android/i.test(ua());
const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) || (/Macintosh/i.test(ua()) && typeof document !== 'undefined' && 'ontouchend' in document);
const isPhone = () => isAndroid() || isIOS();
const APP_NAME = () => (typeof window === 'undefined' ? 'veritybase' : window.location.hostname);

const enc = encodeURIComponent;
export const tmapHref = (q) =>
  isAndroid() ? `intent://search?name=${enc(q)}#Intent;scheme=tmap;package=com.skt.tmap.ku;end` : `tmap://search?name=${enc(q)}`;
const naverWeb = (q) => `https://map.naver.com/p/search/${enc(q)}`;
const naverHref = (q) =>
  isAndroid()
    ? `intent://search?query=${enc(q)}&appname=${enc(APP_NAME())}#Intent;scheme=nmap;package=com.nhn.android.nmap;S.browser_fallback_url=${enc(naverWeb(q))};end`
    : isIOS()
      ? `nmap://search?query=${enc(q)}&appname=${enc(APP_NAME())}`
      : naverWeb(q);
const kakaoHref = (q) => `https://map.kakao.com/link/search/${enc(q)}`;

// 아이폰: 앱 주소(scheme)는 앱이 없으면 아무 일도 안 일어나서, 잠시 뒤에도 화면이 그대로면 대신 열 주소로
function openIOSApp(url, fallback) {
  const timer = setTimeout(() => {
    if (document.visibilityState === 'visible') window.location.href = fallback;
  }, 1500);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'hidden') clearTimeout(timer);
    },
    { once: true },
  );
  window.location.href = url;
}
const TMAP_APPSTORE = 'https://apps.apple.com/kr/app/id431589174';
const NMAP_APPSTORE = 'https://apps.apple.com/kr/app/id311867728';
// 네이버지도 앱 자동차 길안내 바로 시작 (좌표 필요 — 서버 maps.naviTarget 이 네이버 검색 API 로 찾아 줌)
const naverNaviParams = (t) => `dlat=${t.lat}&dlng=${t.lng}&dname=${enc(t.name)}&appname=${enc(APP_NAME())}`;
const naverNaviHref = (t) =>
  isAndroid()
    ? `intent://navigation?${naverNaviParams(t)}#Intent;scheme=nmap;package=com.nhn.android.nmap;end`
    : `nmap://navigation?${naverNaviParams(t)}`;

function choices(q, navi) {
  const list = [{ key: 'kakao', label: '카카오맵', sub: '위치 · 길찾기', href: kakaoHref(q), blank: true }];
  list.push({
    key: 'naver',
    label: '네이버지도',
    sub: '위치 · 길찾기',
    href: naverHref(q),
    blank: !isPhone(),
    onIOS: isIOS() ? () => openIOSApp(naverHref(q), naverWeb(q)) : null,
  });
  // 네이버 길안내: 휴대폰 + 기능 켜짐 + 서버에 네이버 키가 있을 때 (위치 찾는 중이면 잠깐 흐리게)
  if (navi && navi.configured) {
    if (navi.found) {
      list.push({ key: 'navi', label: '네이버 길안내', sub: '바로 안내 시작', href: naverNaviHref(navi), onIOS: isIOS() ? () => openIOSApp(naverNaviHref(navi), NMAP_APPSTORE) : null });
    } else if (navi.loading) {
      list.push({ key: 'navi', label: '네이버 길안내', sub: '위치 찾는 중…', disabled: true });
    }
  }
  if (isPhone() && currentHasFeature('tmapLink')) {
    list.push({ key: 'tmap', label: '티맵', sub: '바로 길안내', href: tmapHref(q), onIOS: isIOS() ? () => openIOSApp(tmapHref(q), TMAP_APPSTORE) : null });
  }
  return list;
}

export default function MapLink({ name }) {
  const [open, setOpen] = useState(false);
  const [navi, setNavi] = useState(null); // { configured, found, lat, lng, name } | { loading }
  const q = String(name || '').replace(/\s*\([^)]*\)\s*$/, '').trim(); // 끝의 (동네, 건물명) 덧붙임은 빼고 검색
  const naviOn = isPhone() && currentHasFeature('naverNavi');
  // 고르기 창을 열 때 위치를 미리 찾아 둠 → 누르는 순간 바로 앱이 열리게
  useEffect(() => {
    if (!open || !naviOn || !q || (navi && !navi.loading)) return;
    let alive = true;
    setNavi({ configured: true, loading: true });
    maps
      .naviTarget(q)
      .then((r) => alive && setNavi(r))
      .catch(() => alive && setNavi({ configured: false }));
    return () => {
      alive = false;
    };
  }, [open, naviOn, q]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!q) return null;
  const kakao = currentHasFeature('addressMap');
  if (!kakao) return null;

  if (!currentHasFeature('mapChooser')) {
    const tmap = currentHasFeature('tmapLink') && isPhone();
    return (
      <>
        <a className="btn-map" href={kakaoHref(q)} target="_blank" rel="noreferrer" title="카카오맵에서 위치 · 길찾기">
          🗺 지도
        </a>
        {tmap && (
          <a className="btn-map btn-tmap" href={tmapHref(q)} onClick={isIOS() ? (e) => (e.preventDefault(), openIOSApp(tmapHref(q), TMAP_APPSTORE)) : undefined} title="티맵 앱으로 길안내">
            🚗 티맵
          </a>
        )}
      </>
    );
  }

  return (
    <>
      <button type="button" className="btn-map" onClick={(e) => (e.stopPropagation(), setOpen(true))} title="지도 · 내비 고르기">
        🗺 지도
      </button>
      {open && (
        <div className="map-pick-backdrop" onClick={(e) => (e.stopPropagation(), setOpen(false))}>
          <div className="map-pick" role="dialog" aria-label="지도 고르기" onClick={(e) => e.stopPropagation()}>
            <div className="map-pick-title">
              <b>어디로 열까요?</b>
              <span className="map-pick-q">{q}</span>
            </div>
            {choices(q, naviOn ? navi : null).map((c) =>
              c.disabled ? (
                <span key={c.key} className={`map-pick-item map-${c.key} disabled`}>
                  <span className="map-pick-name">{c.label}</span>
                  <span className="map-pick-sub">{c.sub}</span>
                </span>
              ) : (
              <a
                key={c.key}
                className={`map-pick-item map-${c.key}`}
                href={c.href}
                {...(c.blank ? { target: '_blank', rel: 'noreferrer' } : {})}
                onClick={(e) => {
                  if (c.onIOS) {
                    e.preventDefault();
                    c.onIOS();
                  }
                  setOpen(false);
                }}
              >
                <span className="map-pick-name">{c.label}</span>
                <span className="map-pick-sub">{c.sub}</span>
              </a>
              ),
            )}
            <button type="button" className="map-pick-cancel" onClick={() => setOpen(false)}>
              닫기
            </button>
          </div>
        </div>
      )}
    </>
  );
}
