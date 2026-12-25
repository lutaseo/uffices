import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { API_MODE, companies } from '../api/index.js';
import { usePageTitle } from '../utils/title.js';
import { today } from '../utils/date.js';
import { setTabApp, tabApp } from '../api/sessionSlots.js';
import BrandMark from '../components/BrandMark.jsx';

// companyCode: 업체 주소(veritybase.vercel.app/업체주소)로 들어오면 그 업체 로그인 화면
// kind: 로그인 주소별 화면
//   'engineer' /업체주소/m  기사모바일 (기사 계정만)
//   'manager'  /업체주소/t  상담실장 (직원 계정만, 로그인 뒤 화면은 일반화면과 같음)
//   'staff'    /업체주소    일반화면 (관리자·실장, 없으면 기사)
//   기사 아이디와 직원 아이디가 같아도 로그인하는 주소로 구분됨
const KINDS = {
  engineer: { label: '기사모바일', sub: '시공기사 전용 · 내 일정 확인과 완료 보고' },
  manager: { label: '상담실장', sub: '상담 실장 전용 · 계약 등록과 상담 관리' },
  staff: { label: '일반화면', sub: '전자계약 · 시공일정 관리 (관리자 · 실장)' },
};
// 예전에 기억해 두던 아이디는 지움 (아이디 자동 저장 기능 없앰 — 같은 기기를 여럿이 쓰는 경우)
try {
  ['lastLoginId', 'lastLoginId.engineer'].forEach((k) => localStorage.removeItem(k));
} catch {
  // 저장소를 못 쓰는 브라우저면 지울 것도 없음
}
// 이 탭이 어느 로그인 주소로 들어왔는지 (일반 / 상담실장 /t / 기사모바일 /m) — 탭마다 따로 (sessionSlots.js)
//   상담실장 화면 메뉴, 로그아웃 뒤 돌아갈 로그인 화면, 서버에 보낼 로그인 칸에 씀
// [더좋은집] 아이디·비밀번호 저장 (기능 rememberLoginId 켜진 업체만): 아이디는 업체 주소·로그인 화면 종류마다 따로 이 기기에, 비밀번호는 아래 브라우저 보관함에
const savedIdKey = (code, kind) => `vb.savedLoginId.${code}.${kind}`;
const readSavedId = (code, kind) => {
  try {
    return localStorage.getItem(savedIdKey(code, kind)) || '';
  } catch {
    return '';
  }
};
const writeSavedId = (code, kind, id) => {
  try {
    if (id) localStorage.setItem(savedIdKey(code, kind), id);
    else localStorage.removeItem(savedIdKey(code, kind));
  } catch {
    // 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)면 저장 안 함
  }
};

// 비밀번호는 앱이 직접 저장하지 않고 브라우저 비밀번호 보관함(크롬·삼성 인터넷·엣지의 '비밀번호 저장')에 맡김
//   지원 안 하는 브라우저(아이폰 사파리 등)는 그 브라우저의 자체 비밀번호 저장(키체인) 안내가 뜸
const credApi = () => (typeof window !== 'undefined' && window.PasswordCredential && navigator.credentials ? navigator.credentials : null);
const storeCredential = async (id, password, name) => {
  const api = credApi();
  if (!api) return;
  try {
    await api.store(new window.PasswordCredential({ id, password, name: name || id }));
  } catch {
    // 사용자가 거절하거나 막혀 있으면 그냥 넘어감
  }
};
const loadCredential = async () => {
  const api = credApi();
  if (!api) return null;
  try {
    const c = await api.get({ password: true, mediation: 'optional' });
    return c && c.type === 'password' ? c : null;
  } catch {
    return null;
  }
};

// 로그인 화면 아래 '계정 발급·이용기간 문의' 운영자 연락처 (누르면 휴대폰에서 바로 전화)
const OPERATOR_TEL = '010-2479-4510';

export const setLoginEntry = (kind) => setTabApp(kind);
export const loginEntry = () => tabApp();

export default function LoginPage({ companyCode = '', kind = 'staff' }) {
  const { label, sub: subText } = KINDS[kind] || KINDS.staff;
  const { login } = useAuth();
  const [company, setCompany] = useState(undefined); // undefined: 확인 중, null: 없는 주소
  useEffect(() => {
    if (!companyCode) return;
    // 서버가 잠깐 바쁘거나 통신이 끊겨 못 받아 온 것은 '없는 업체'가 아님 — 로그인 칸은 열어 두고 몇 번 다시 물어봄
    let alive = true;
    let timer;
    const ask = (left) =>
      companies
        .publicInfo(companyCode)
        .then((c) => alive && setCompany(c))
        .catch(() => {
          if (alive && left > 0) timer = setTimeout(() => ask(left - 1), 1500);
        });
    ask(3);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [companyCode]);
  // 탭 이름: 업체 주소 없으면 운영자 로그인
  const shortName = !companyCode ? 'VerityBase 운영자' : `${company?.name || ''} ${kind === 'engineer' ? '기사' : kind === 'manager' ? '상담' : ''}`.trim();
  usePageTitle(companyCode ? `${label} 로그인 · ${company?.name ? `${company.name} ` : ''}VerityBase` : 'VerityBase 운영자 로그인', shortName);
  const [loginId, setLoginId] = useState('');
  const [rememberId, setRememberId] = useState(true);
  const canRemember = !!(companyCode && company?.rememberId);
  // 저장해 둔 아이디 채우기 (기능이 켜진 업체, 아직 아무것도 안 쳤을 때만)
  useEffect(() => {
    if (!canRemember) return;
    const saved = readSavedId(companyCode, kind);
    if (saved) setLoginId((cur) => cur || saved);
    // 브라우저 보관함에 저장된 아이디·비밀번호가 있으면 함께 채움
    let alive = true;
    loadCredential().then((cred) => {
      if (!alive || !cred) return;
      if (saved && cred.id !== saved) return; // 다른 아이디 비밀번호는 채우지 않음
      setLoginId((cur) => cur || cred.id);
      setPassword((cur) => cur || cred.password || '');
    });
    return () => {
      alive = false;
    };
  }, [canRemember, companyCode, kind]);
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const pwRef = useRef(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!loginId.trim() || !password) {
      setError('아이디와 비밀번호를 입력해 주세요.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      setTabApp(kind); // 이 탭의 로그인 칸 = 로그인 화면 종류
      await login(loginId, password, companyCode, kind);
      if (canRemember) {
        writeSavedId(companyCode, kind, rememberId ? loginId.trim() : '');
        if (rememberId) storeCredential(loginId.trim(), password, company?.name);
        else credApi()?.preventSilentAccess?.().catch(() => {});
      }
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
      // 틀린 비밀번호는 지우고 비밀번호 칸으로 — 다시 칠 때 일일이 지우지 않게
      setPassword('');
      setTimeout(() => pwRef.current?.focus(), 0);
    }
  };

  return (
    <div className="login-bg">
      <div className={`login-card kind-${kind}`}>
        <div className="login-left">
          <BrandMark className="large" />
          <h1>{company ? `${company.name} VerityBase` : 'VerityBase'}</h1>
          <p className="login-kind">{label}</p>
          <p className="login-sub">{subText}</p>
          {company?.periodEnd && <UsePeriod start={company.periodStart} end={company.periodEnd} />}
          {companyCode && company === null && <p className="login-error">존재하지 않는 업체 주소입니다 ({companyCode}). 주소를 확인해 주세요.</p>}
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <fieldset className="login-fields" disabled={!!companyCode && company === null}>
          <input
            type="text"
            name="username"
            id="login-username"
            placeholder="아이디 입력"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
          />
          <div className="login-pw">
            <input
              ref={pwRef}
              type={showPw ? 'text' : 'password'}
              name="password"
              id="login-password"
              placeholder="비밀번호 입력"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
            <button type="button" className="login-pw-toggle" onMouseDown={(e) => e.preventDefault()} onClick={() => setShowPw((v) => !v)} aria-label={showPw ? '비밀번호 숨기기' : '비밀번호 보기'} aria-pressed={showPw}>
              {showPw ? '숨기기' : '보기'}
            </button>
          </div>
          {canRemember && (
            <label className="login-remember">
              <input type="checkbox" checked={rememberId} onChange={(e) => setRememberId(e.target.checked)} /> 아이디·비밀번호 저장
            </label>
          )}
          <button type="submit" disabled={submitting}>
            {submitting ? '로그인 중...' : '로그인'}
          </button>
          </fieldset>
          {error && <p className="login-error">{error}</p>}
        </form>

        <div className="login-footer">
          <span>
            ⓘ 계정 발급 및 이용기간 문의: <a href={`tel:${OPERATOR_TEL.replace(/-/g, '')}`}>{OPERATOR_TEL}</a>
          </span>
          <span className="login-copy">ⓒ VerityBase. ALL RIGHTS RESERVED</span>
        </div>

        {API_MODE === 'demo' && (
          <div className="login-demo">
            테스트 계정 — 운영자: super / super1234 · 관리자: admin / admin1234 · 실장: manager / manager1234 · 기사: gong / gong1234
            <br />
            ⚠ 데모 모드: 입력한 내용이 이 기기에만 저장됩니다. 서버 연결 상태는 <a href="/api/rpc" target="_blank" rel="noreferrer">/api/rpc</a> 에서 확인하세요.
          </div>
        )}
      </div>
    </div>
  );
}

// 이용기간: 언제까지 쓸 수 있는지 + 남은 날 (만료·시작 전이면 그렇게 표시)
function UsePeriod({ start, end }) {
  const t = today();
  const days = Math.round((Date.parse(end) - Date.parse(t)) / 86400000);
  let note = `남은 기간 ${days}일`;
  if (start && t < start) note = `${start}부터 사용 가능`;
  else if (days < 0) note = '이용기간 만료';
  else if (days === 0) note = '오늘까지';
  return (
    <p className={`login-period ${days < 0 ? 'expired' : days <= 30 ? 'soon' : ''}`}>
      사용 가능 기간 <b>{start ? `${start} ~ ` : '~ '}{end}</b> 까지 · <span className="nowrap">{note}</span>
    </p>
  );
}
