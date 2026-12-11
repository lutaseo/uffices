// ============================================================
// 안정성 시험 — 두 업체(더좋은집 · 신화탄성 기능 켠 업체)가 한 서버를 같이 쓸 때
//   직원 · 기사가 동시에 계약 등록(일반 · 신화탄성 양식) · 목록 · 일정 · 기사모바일 · 로그아웃/로그인을 섞어서 하고,
//   중간중간 다른 업체 계약을 열어 보려고 시도 → 끝나면
//   ① 서버 오류(500) 0건  ② 다른 업체 자료가 한 번도 보이지 않음  ③ DB 에 업체 번호 섞임·계약번호 겹침 없음 을 확인
//
//   LOAD_DATABASE_URL=postgresql://...(비어 있는 시험 전용 DB) node tests/load/mixed.mjs
//   선택: USERS=20(업체당 직원) ENGINEERS=5(업체당 기사) SECONDS=90 THINK=2-8
//
// ⚠ 시험 DB 의 표를 모두 지우고 시작합니다. 실서비스(Supabase) 주소는 거부합니다.
// ============================================================
import { fork } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import pg from 'pg';

const url = process.env.LOAD_DATABASE_URL;
if (!url) throw new Error('LOAD_DATABASE_URL 환경변수가 필요합니다 (시험 전용 DB).');
if (/supabase/i.test(url)) throw new Error('실서비스(Supabase) DB 에서는 시험할 수 없습니다.');
const USERS = Number(process.env.USERS || 20);
const ENGINEERS = Number(process.env.ENGINEERS || 5);
const SECONDS = Number(process.env.SECONDS || 90);
const [TMIN, TMAX] = String(process.env.THINK || '2-8').split('-').map((x) => Number(x) * 1000);
const PORTS = [3301, 3302, 3303, 3304];
Object.assign(process.env, {
  DATABASE_URL: url,
  SESSION_SECRET: process.env.SESSION_SECRET || 'mixed-test-secret-0123456789abcdef-0123456789abcdef',
  INIT_SUPER_LOGIN: 'super',
  INIT_SUPER_PASSWORD: 'super-mixed-1234',
  INIT_DEMO_DATA: 'true',
});

// ---------- 1. 시험 자료: 더좋은집(데모) + 신화탄성 기능 켠 업체 ----------
const c0 = new pg.Client({ connectionString: url });
await c0.connect();
await c0.query(`DROP TABLE IF EXISTS meta, companies, users, engineers, engineer_offs, teams, products, apartments, customers,
  contracts, notifications, contract_signatures, payment_receipts, audit_logs CASCADE`);
await c0.end();
const { handleRpc } = await import('../../server/handler.js');
const { closePool } = await import('../../server/pg.js');
const { ALL_PERMISSION_KEYS } = await import('../../frontend/src/auth/permissions.js');
const local = (co = '') => {
  let cookie = '';
  return async (service, method, ...args) => {
    const out = await handleRpc({ body: { service, method, args }, headers: { cookie, host: 'mixed.local', ...(co ? { 'x-vb-co': co } : {}) } });
    if (out.headers['Set-Cookie']) cookie = out.headers['Set-Cookie'].split(';')[0];
    const b = JSON.parse(out.body);
    if (out.status !== 200) throw new Error(`${service}.${method}: ${b.error?.message}`);
    return b.result;
  };
};
const sup = local();
await sup('auth', 'login', 'super', 'super-mixed-1234');
const good = (await sup('companies', 'list')).find((c) => c.code === 'thegood');
const paint = await sup('companies', 'create', {
  company: { code: 'shinhwa', name: '신화탄성시험', periodStart: '2026-01-01', periodEnd: '2027-12-31' },
  admin: { loginId: 'shadmin', password: 'shin12345', name: '신화관리자' },
});
await sup('companies', 'update', paint.id, { features: { paintContract: true, regionSort: true } });
const COS = [
  { code: 'thegood', id: good.id, admin: ['admin', 'admin1234'], paint: false },
  { code: 'shinhwa', id: paint.id, admin: ['shadmin', 'shin12345'], paint: true },
];
const today = new Date();
const dateIn = (d) => new Date(today.getTime() + d * 86400000).toISOString().slice(0, 10);
const APTS = ['경기도 고양시 일산 위시티', '경기도 수원시 영통구 아파트', '서울 송파구 헬리오시티', '인천 서구 청라 푸르지오', '경기도 남양주시 다산 자이'];
for (const co of COS) {
  const a = local(co.code);
  await a('auth', 'login', ...co.admin, co.code);
  co.engineers = [];
  for (let k = 0; k < ENGINEERS; k++) {
    const e = await a('engineers', 'save', { name: `${co.code}기사${k}`, phone: `010-7${co.paint ? 1 : 2}00-${String(k).padStart(4, '0')}`, categories: ['탄성', '줄눈'], loginId: `${co.code}eng${k}`, password: 'eng12345' });
    co.engineers.push(e.id);
  }
  for (let k = 0; k < USERS; k++) {
    await a('users', 'create', { loginId: `${co.code}m${k}`, password: 'mgr12345', name: `${co.code}실장${k}`, role: 'MANAGER', permissions: ALL_PERMISSION_KEYS, dataScope: 'ALL', phone: `010-6${co.paint ? 1 : 2}00-${String(k).padStart(4, '0')}` });
  }
  // 처음 계약 몇 건 (다른 업체가 열어 보려 할 대상)
  co.seedIds = [];
  for (let k = 0; k < 30; k++) {
    const c = await a('contracts', 'create', { brand: co.paint ? '신화탄성시험' : '더좋은집', category: '줄눈', customerName: `${co.code}기존${k}`, customerPhone: `010-5${co.paint ? 1 : 2}00-${String(k).padStart(4, '0')}`, aptName: APTS[k % APTS.length], contractDate: dateIn(-k), totalAmount: 500000, payments: [], schedules: [{ date: dateIn(k % 7), time: '10:00', assignType: 'engineer', engineerId: co.engineers[k % ENGINEERS] }] }).catch((e) => console.log('기존 계약 실패', e.message));
    if (c?.id) co.seedIds.push(c.id);
  }
}
await closePool();

// ---------- 2. 서버 4대 (Vercel 처럼 같은 DB) ----------
const LOG = process.env.LOAD_LOG;
const servers = await Promise.all(PORTS.map((p) => new Promise((ok) => {
  const s = fork(new URL('./server.mjs', import.meta.url), [String(p)], { env: { ...process.env, DATABASE_POOL_MAX: '20' }, silent: true });
  s.on('message', (m) => m === 'ready' && ok(s));
  if (LOG) s.stderr.on('data', (d) => appendFileSync(LOG, `[${p}] ${d}`));
})));

// ---------- 3. 가상 사용자 ----------
const stats = {};
let leaks = 0; // 다른 업체 자료가 보인 횟수 (0 이어야 함)
const leakNotes = [];
const rec = (name, ms, err) => {
  const s = (stats[name] ||= { t: [], fail: 0, errs: {} });
  s.t.push(ms);
  if (err) { s.fail++; s.errs[err] = (s.errs[err] || 0) + 1; }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);
let seqNo = 0;
function client(co, idx, kind = 'staff') {
  let cookie = '';
  // expect: 이 응답 번호면 정상 (예: 다른 업체 계약 열기 = 막혀야 정상) — 그 밖의 200 아닌 응답은 모두 오류로 셈
  const call = async (service, method, ...args) => call.as(null, service, method, ...args);
  call.as = async (expect, service, method, ...args) => {
    const t = Date.now();
    let err = null, body = null, status = 0;
    for (let attempt = 0; attempt < 3; attempt++) {
      err = null;
      try {
        const r = await fetch(`http://localhost:${PORTS[idx % PORTS.length]}/api/rpc`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie, 'x-vb-co': co.code, ...(kind === 'engineer' ? { 'x-vb-app': 'engineer' } : {}) },
          body: JSON.stringify({ service, method, args }),
        });
        const sc = r.headers.get('set-cookie');
        if (sc) cookie = sc.split(';')[0];
        status = r.status;
        body = JSON.parse(await r.text());
        if (body?.error?.code === 'BUSY' && attempt < 2) { await sleep([1500, 3000][attempt]); continue; } // 화면처럼 다시 보냄
        if (status !== 200 && !(expect && status !== 200)) err = `${status} ${body?.error?.message || ''}`.slice(0, 50);
      } catch (e) { err = e.message; }
      break;
    }
    rec(`${service}.${method}`, Date.now() - t, err);
    return { status, body, result: body?.result };
  };
  return call;
}
const other = (co) => COS.find((c) => c !== co);
// 응답 안에 다른 업체 표시가 있으면 섞인 것
const checkLeak = (co, where, data) => {
  const s = JSON.stringify(data || '');
  const o = other(co).code;
  if (s.includes(`${o}기존`) || s.includes(`${o}실장`) || s.includes(`${o}기사`) || s.includes(`"companyId":${other(co).id},`)) {
    leaks++;
    if (leakNotes.length < 5) leakNotes.push(`${co.code} ${where}`);
  }
};

async function staff(co, i, until) {
  const call = client(co, i);
  await sleep(rnd(0, 8000));
  await call('auth', 'login', `${co.code}m${i}`, 'mgr12345', co.code);
  let mine = null;
  while (Date.now() < until) {
    await sleep(rnd(TMIN, TMAX));
    const p = Math.random();
    if (p < 0.25) { const r = await call('contracts', 'listCached', {}, ''); checkLeak(co, '계약 목록', r.result); }
    else if (p < 0.45) { const r = await call('schedules', 'list', { from: dateIn(-3), to: dateIn(10) }); checkLeak(co, '일정', r.result); }
    else if (p < 0.65) {
      const n = ++seqNo;
      const eng = co.engineers[n % co.engineers.length];
      const r = co.paint && Math.random() < 0.7
        ? await call('contracts', 'createPaint', {
          aptName: APTS[n % APTS.length], dong: '101', ho: String(100 + (n % 900)), customerName: `신화고객${n}`, customerPhone: `010-3${String(n % 1000).padStart(3, '0')}-${String(n % 10000).padStart(4, '0')}`,
          products: [{ name: '에코그리트', selected: true, places: ['베란다', '세탁실'], warranty: '13년', price: '900000', zone: '2구역' }],
          molds: ['드레스룸'], asCoverage: true, finalAmount: '800000', depositMethod: '계좌이체', deposit: '10000', contractDate: dateIn(0), category: '탄성',
        })
        : await call('contracts', 'create', { brand: co.paint ? '신화탄성시험' : '더좋은집', category: '줄눈', customerName: `${co.code}신규${n}`, customerPhone: `010-4${String(n % 1000).padStart(3, '0')}-${String(n % 10000).padStart(4, '0')}`, aptName: APTS[n % APTS.length], contractDate: dateIn(0), totalAmount: 700000, payments: [], schedules: [{ date: dateIn(n % 5), time: '13:00', assignType: 'engineer', engineerId: eng }] });
      if (r.result?.id) mine = r.result.id;
    } else if (p < 0.75) {
      if (mine) { const g = await call('contracts', 'get', mine); if (g.result) await call('contracts', 'update', mine, { ...g.result, memo: `수정 ${Date.now()}` }); }
    } else if (p < 0.85) {
      const r = await call('contracts', 'get', co.seedIds[Math.floor(Math.random() * co.seedIds.length)]);
      checkLeak(co, '계약 보기', r.result);
    } else if (p < 0.93) {
      // 다른 업체 계약을 열어 보려는 시도 → 막혀야 함
      const id = other(co).seedIds[Math.floor(Math.random() * other(co).seedIds.length)];
      const r = await call.as('blocked', 'contracts', 'get', id);
      if (r.status === 200 && r.result) { leaks++; if (leakNotes.length < 5) leakNotes.push(`${co.code} 가 다른 업체 계약 ${id} 열림`); }
    } else {
      await call('auth', 'logout');
      const me = await call.as('blocked', 'auth', 'me');
      if (me.status === 200) { leaks++; if (leakNotes.length < 5) leakNotes.push(`${co.code} 로그아웃 뒤에도 로그인 상태`); }
      await call('auth', 'login', `${co.code}m${i}`, 'mgr12345', co.code);
    }
  }
}

async function engineer(co, k, until) {
  const call = client(co, k + 100, 'engineer');
  await sleep(rnd(0, 8000));
  await call('auth', 'login', `${co.code}eng${k}`, 'eng12345', co.code, 'engineer');
  while (Date.now() < until) {
    await sleep(rnd(TMIN, TMAX));
    const r = await call('engineerApp', 'mySchedules', { from: dateIn(-1), to: dateIn(7) });
    checkLeak(co, '기사 일정', r.result);
    const s = (r.result || []).find((x) => !x.isAs && x.date === dateIn(0));
    if (s && Math.random() < 0.3) await call('engineerApp', 'report', { contractId: s.contractId, stepIndex: s.stepIndex, mobileStatus: '시공시작', memo: '' });
  }
}

console.log(`안정성 시험: 업체 2곳(더좋은집 · 신화탄성 기능) × 직원 ${USERS}명 + 기사 ${ENGINEERS}명, ${SECONDS}초 (한 사람이 ${TMIN / 1000}~${TMAX / 1000}초마다)`);
const t0 = Date.now();
const until = t0 + SECONDS * 1000;
await Promise.all(COS.flatMap((co) => [
  ...Array.from({ length: USERS }, (_, i) => staff(co, i, until)),
  ...Array.from({ length: ENGINEERS }, (_, k) => engineer(co, k, until)),
]));
servers.forEach((s) => s.kill());

// ---------- 4. 결과 ----------
const pct = (a, q) => a[Math.min(a.length - 1, Math.floor(a.length * q))];
console.log(`\n■ 요청별 (${Math.round((Date.now() - t0) / 1000)}초)`);
console.log('요청'.padEnd(26), '건수', '오류', ' 중간ms', '  95%ms', ' 최대ms');
let fails = 0;
for (const [k, s] of Object.entries(stats).sort()) {
  const t = s.t.sort((a, b) => a - b);
  fails += s.fail;
  console.log(k.padEnd(28), String(t.length).padStart(4), String(s.fail).padStart(4), ...[pct(t, 0.5), pct(t, 0.95), t[t.length - 1]].map((v) => String(v).padStart(7)));
  for (const [e, c] of Object.entries(s.errs)) console.log('    오류', c, '건:', e);
}
const db = new pg.Client({ connectionString: url });
await db.connect();
const q = async (sql) => (await db.query(sql)).rows[0];
const mismatch = await q(`SELECT count(*)::int n FROM contracts WHERE (data->>'companyId')::bigint <> company_id`);
const dupNo = await q(`SELECT count(*)::int n FROM (SELECT company_id, data->>'no' FROM contracts WHERE data->>'no' IS NOT NULL GROUP BY 1, 2 HAVING count(*) > 1) x`);
const dupPhone = await q(`SELECT count(*)::int n FROM (SELECT id FROM contracts GROUP BY id HAVING count(*) > 1) x`);
const crossEng = await q(`SELECT count(*)::int n FROM contracts c, jsonb_array_elements(c.data->'schedules') s JOIN engineers e ON e.id = (s->>'engineerId')::bigint WHERE e.company_id <> c.company_id`);
const perCo = (await db.query(`SELECT company_id, count(*)::int n FROM contracts GROUP BY 1 ORDER BY 1`)).rows;
await db.end();
console.log('\n■ 확인');
console.log(`  오류(서버 오류·권한·입력 오류 등 예상 못 한 응답): ${fails}건`);
console.log(`  다른 업체 자료가 보이거나 열린 횟수: ${leaks}건${leakNotes.length ? ` (${leakNotes.join(' / ')})` : ''}`);
console.log(`  DB: 업체 번호 섞인 계약 ${mismatch.n}건 · 업체 안 계약번호 겹침 ${dupNo.n}건 · 같은 번호(id) 계약 ${dupPhone.n}건 · 다른 업체 기사가 배정된 일정 ${crossEng.n}건`);
console.log(`  업체별 계약 수: ${perCo.map((r) => `${Number(r.company_id) === Number(good.id) ? '더좋은집' : '신화탄성'} ${r.n}건`).join(', ')}`);
const ok = !fails && !leaks && !mismatch.n && !dupNo.n && !dupPhone.n && !crossEng.n;
console.log(ok ? '\n✔ 통과' : '\n✘ 문제 있음');
process.exit(ok ? 0 : 1);
