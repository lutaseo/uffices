import React, { useEffect, useMemo, useRef, useState } from 'react';
import { contracts } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { navigate, setLeaveGuard } from '../router.js';
import AptSearchInput from '../components/AptSearchInput.jsx';
import MoneyInput from '../components/MoneyInput.jsx';
import { MOLD_PRICE, MOLD_ROOMS, PAINT_PLACES, PAINT_STYLE_CATEGORIES, REVIEW_PAYBACK, WARRANTY_YEARS, PAINT_ZONES, contractTermsFor, currentCategories, currentHasFeature } from '../constants.js';
import { today } from '../utils/date.js';
import { won } from '../utils/format.js';

// [신화탄성] 계약서 화면으로 계약 등록 (기능 paintContract, PC·태블릿)
//   신화탄성 종이 계약서와 같은 모양의 한 화면에서 바로 작성 → 저장하면 계약 상세로
//   휴대폰(좁은 화면)은 ContractPage 가 기존 등록 화면을 보여줌
const PRODUCTS = [
  { name: '에코그리트', sub: '그리트 + 에어로겔' },
  { name: '그리트스톤', sub: '그리트 + 규조토' },
  { name: '에어로코트', sub: '에어로겔 80%' },
  { name: '큐빅스', sub: '실리카', kind: '친환경 탄성코트 페인트' },
];
const METHODS = [
  ['현금', '현금'],
  ['계좌이체', '이체'],
  ['카드', '카드'],
];
const manwon = (n) => `${won(Math.round(n / 10000))}만원`;

const emptyForm = () => ({
  aptName: '',
  dong: '',
  ho: '',
  aptType: '',
  customerName: '',
  customerPhone: '',
  customerPhone2: '',
  products: PRODUCTS.map((p) => ({ name: p.name, selected: false, places: [], warranty: '', price: '', zone: '' })),
  molds: [],
  moldNote: '', // 곰팡이방지 살균시공 비고 (추가 장소 등)
  asCoverage: false,
  voucher: false, // 할인 체크는 처음에 빠진 상태 (해당될 때만 체크)
  reviewDiscount: false,
  event: '',
  finalAmount: '',
  depositMethod: '계좌이체',
  deposit: '',
  reviewPayback: false,
  memo: '',
  contractDate: today(),
});

export default function PaintContractForm({ onClose }) {
  const { company, handleError } = useAuth();
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const pad = useRef(null); // 서명란 { hasInk(), image(), clear() }
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setProduct = (i, k, v) =>
    setForm((f) => ({
      ...f,
      products: f.products.map((p, j) => (j === i ? { ...p, [k]: v } : k === 'selected' && v ? { ...p, selected: false } : p)),
    }));
  const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const category = currentCategories().find((c) => PAINT_STYLE_CATEGORIES.includes(c)) || currentCategories()[0];
  const picked = form.products.find((p) => p.selected);
  const base = Number(picked?.price) || 0;
  const final = form.finalAmount === '' ? base : Number(form.finalAmount) || 0;
  const deposit = Number(form.deposit) || 0;
  const balance = Math.max(0, final - deposit);
  const terms = useMemo(() => contractTermsFor(company, company?.brands?.[0], [category]), [company, category]);
  const [y, m, d] = (form.contractDate || today()).split('-');
  const dirty = !!(form.customerName || form.aptName || picked);

  useEffect(() => setLeaveGuard(() => (dirty && !saving ? '작성 중인 계약서가 있습니다. 나가시겠습니까?' : null)), [dirty, saving]);

  const save = async () => {
    if (!form.aptName.trim()) return alert('아파트명을 입력해 주세요.');
    if (!form.customerName.trim()) return alert('고객명을 입력해 주세요.');
    if (form.customerPhone.replace(/\D/g, '').length < 10) return alert('연락처를 입력해 주세요.');
    if (!picked) return alert('제품을 선택해 주세요. (선택 칸 체크)');
    if (!base) return alert(`${picked.name} 금액을 입력해 주세요.`);
    if (final > base) return alert('최종 금액이 기본 시공 금액보다 큽니다.');
    if (deposit > final) return alert('계약금이 최종 금액보다 큽니다.');
    setSaving(true);
    try {
      const signature = pad.current?.hasInk() ? pad.current.image() : '';
      if (!signature && !window.confirm('고객 서명 없이 등록할까요?\n서명은 등록 뒤 계약서 보기에서도 받을 수 있습니다.')) return setSaving(false);
      const saved = await contracts.createPaint({ ...form, category, signature, signerName: form.customerName });
      setLeaveGuard(null);
      onClose(saved);
    } catch (e) {
      handleError(e);
      setSaving(false);
    }
  };

  const info = [
    ['사업자번호', company?.bizNo, '대표', company?.ceo],
    ['상호', company?.name, '종목', company?.bizItem],
    ['업태', company?.bizType, '고객센터', company?.csPhone],
    ['휴대번호', company?.mobile, '빠른문의', company?.quickPhone],
  ];

  return (
    <div className="page-card paint-form">
      <div className="paint-form-bar">
        <button type="button" className="btn-text" onClick={() => onClose(null)}>
          ← 취소
        </button>
        <button type="button" className="btn-text" onClick={() => navigate('/contracts/new?classic=1', { replace: true })}>
          기존 등록 화면으로
        </button>
      </div>

      <h2 className="paint-form-title">{company?.name || '신화탄성'} 계약서</h2>

      <table className="pf-table pf-head">
        <tbody>
          <tr>
            <th>아파트명</th>
            <td>
              <AptSearchInput value={form.aptName} onChange={(v) => set('aptName', v)} required />
            </td>
            <th>고객명</th>
            <td>
              <input className="pf-input" value={form.customerName} onChange={(e) => set('customerName', e.target.value)} placeholder="고객명" />
            </td>
          </tr>
          <tr>
            <th>동 호수(타입)</th>
            <td className="pf-dongho">
              <input className="pf-input sm" value={form.dong} onChange={(e) => set('dong', e.target.value.replace(/동$/, ''))} inputMode="numeric" />동
              <input className="pf-input sm" value={form.ho} onChange={(e) => set('ho', e.target.value.replace(/호$/, ''))} inputMode="numeric" />호 (
              <input className="pf-input xs" value={form.aptType} onChange={(e) => set('aptType', e.target.value)} placeholder="타입" />)
            </td>
            <th>연락처</th>
            <td className="pf-phones">
              <input className="pf-input" value={form.customerPhone} onChange={(e) => set('customerPhone', e.target.value)} inputMode="tel" placeholder="010-0000-0000" />
              <input className="pf-input" value={form.customerPhone2} onChange={(e) => set('customerPhone2', e.target.value)} inputMode="tel" placeholder="두 번째 번호 (선택)" />
            </td>
          </tr>
        </tbody>
      </table>

      <table className="pf-table pf-products">
        <thead>
          <tr>
            <th>제품명</th>
            <th>시공장소</th>
            <th>품질보증</th>
            <th>선택</th>
            <th>금액</th>
            <th>비고(구역)</th>
          </tr>
        </thead>
        <tbody>
          {PRODUCTS.map((p, i) => {
            const row = form.products[i];
            return (
              <tr key={p.name} className={row.selected ? 'on' : ''}>
                <td className="pf-product">
                  <small>{p.kind || '친환경 프리미엄 페인트'}</small>
                  <strong>{p.name}</strong>
                  <small>({p.sub})</small>
                </td>
                <td className="pf-places">
                  {PAINT_PLACES.map((pl) => (
                    <label key={pl}>
                      <input type="checkbox" checked={row.places.includes(pl)} onChange={() => setProduct(i, 'places', toggle(row.places, pl))} /> {pl}
                    </label>
                  ))}
                </td>
                <td className="pf-warranty">
                  A/S
                  <select className="pf-input xs" value={row.warranty} onChange={(e) => setProduct(i, 'warranty', e.target.value)} aria-label={`${p.name} 품질보증`}>
                    <option value="">선택</option>
                    {WARRANTY_YEARS.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="pf-select">
                  <input type="checkbox" checked={row.selected} onChange={(e) => setProduct(i, 'selected', e.target.checked)} aria-label={`${p.name} 선택`} />
                </td>
                <td>
                  <MoneyInput value={row.price} onChange={(v) => setProduct(i, 'price', v)} className="pf-input money" />
                </td>
                <td>
                  <select className="pf-input" value={row.zone} onChange={(e) => setProduct(i, 'zone', e.target.value)} aria-label={`${p.name} 구역`}>
                    <option value="">선택</option>
                    {PAINT_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            );
          })}
          <tr>
            <th>곰팡이방지 살균시공</th>
            <td colSpan={5} className="pf-checks">
              {MOLD_ROOMS.map((room) => (
                <label key={room}>
                  <input type="checkbox" checked={form.molds.includes(room)} onChange={() => set('molds', toggle(form.molds, room))} /> {room} {manwon(MOLD_PRICE)}
                </label>
              ))}
              <span className="sub-text">체크하면 서비스(0원)로 들어갑니다</span>
              <input className="pf-input pf-mold-note" value={form.moldNote} onChange={(e) => set('moldNote', e.target.value)} maxLength={200} placeholder="비고 (예: 신발장 추가)" aria-label="곰팡이방지 비고" />
            </td>
          </tr>
          <tr>
            <th>AS 보장범위</th>
            <td colSpan={5} className="pf-checks">
              <label>
                <input type="checkbox" checked={form.asCoverage} onChange={(e) => set('asCoverage', e.target.checked)} /> 곰팡이, 들뜸 AS보장
              </label>
            </td>
          </tr>
        </tbody>
      </table>

      <table className="pf-table pf-amounts">
        <caption>※ 최종 계약금액 안내 ※</caption>
        <thead>
          <tr>
            <th>항목</th>
            <th>내역</th>
            <th>금액</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>기본 시공 금액</th>
            <td className="pf-red">{picked?.name || '제품 선택'}</td>
            <td className="pf-red pf-num">{base ? `${won(base)}원` : '-'}</td>
          </tr>
          <tr>
            <th>상품권 할인</th>
            <td>
              <label>
                <input type="checkbox" checked={form.voucher} onChange={(e) => set('voucher', e.target.checked)} /> 상품권 2만원 할인적용
              </label>
            </td>
            <td rowSpan={3} className="pf-event-total">
              <textarea className="pf-input pf-red" rows={3} value={form.event} onChange={(e) => set('event', e.target.value)} placeholder="박람회 총 할인혜택 적용" />
            </td>
          </tr>
          <tr>
            <th>카페/단톡방 계약후기할인</th>
            <td>
              <label>
                <input type="checkbox" checked={form.reviewDiscount} onChange={(e) => set('reviewDiscount', e.target.checked)} /> 카페, 단톡방 2만원 계약후기 할인적용
              </label>
            </td>
          </tr>
          <tr>
            <th>박람회 이벤트혜택</th>
            <td className="sub-text">오른쪽 칸에 할인 내용 (예: 선착순 10% + 업그레이드 10만원)</td>
          </tr>
          <tr className="pf-total">
            <th>금액</th>
            <td colSpan={2}>
              <MoneyInput value={form.finalAmount} onChange={(v) => set('finalAmount', v)} className="pf-input money pf-red" placeholder={base ? won(base) : '최종 금액'} />
            </td>
          </tr>
          <tr>
            <th>계약금</th>
            <td className="pf-checks">
              {METHODS.map(([v, label]) => (
                <label key={v}>
                  <input type="radio" name="pf-method" checked={form.depositMethod === v} onChange={() => set('depositMethod', v)} /> {label}
                </label>
              ))}
            </td>
            <td>
              <MoneyInput value={form.deposit} onChange={(v) => set('deposit', v)} className="pf-input money pf-red" />
            </td>
          </tr>
          <tr>
            <th>잔금</th>
            <td colSpan={2} className="pf-red pf-num">{final ? `${won(balance)}원` : '-'}</td>
          </tr>
          <tr>
            <th>시공후기 페이백</th>
            <td>
              <label>
                <input type="checkbox" checked={form.reviewPayback} onChange={(e) => set('reviewPayback', e.target.checked)} /> 시공 후기이벤트 참여 {manwon(REVIEW_PAYBACK)} 할인
              </label>
            </td>
            <td className="pf-red pf-num">{final && form.reviewPayback ? `${won(Math.max(0, balance - REVIEW_PAYBACK))}원` : '-'}</td>
          </tr>
          <tr>
            <th>메모 (내부)</th>
            <td colSpan={2}>
              <textarea className="pf-input" rows={2} value={form.memo} onChange={(e) => set('memo', e.target.value)} placeholder="비밀유지, 신발장 S/V 등 — 본사·기사만 봄" />
            </td>
          </tr>
        </tbody>
      </table>

      <div className="pf-bottom">
        <div className="pf-terms">
          <b>비고</b>
          {terms.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
        <table className="pf-table pf-company">
          <tbody>
            {info.map(([k1, v1, k2, v2]) => (
              <tr key={k1}>
                <th>{k1}</th>
                <td>{v1 || '-'}</td>
                <th>{k2}</th>
                <td>{v2 || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pf-date">
        <input type="date" className="pf-input" value={form.contractDate} onChange={(e) => set('contractDate', e.target.value)} />
        <span>
          {y}년 {m}월 {d}일 · 위 계약 내용에 동의하여 서명합니다.
        </span>
      </div>
      <SignBox ref={pad} name={form.customerName} />

      <div className="pf-actions">
        <button type="button" className="btn-dark-lg" onClick={save} disabled={saving}>
          {saving ? '저장 중…' : '계약 등록'}
        </button>
      </div>
    </div>
  );
}

// [신화탄성] 등록 전 고객 서명란 (기능 paintContract, 비워 두고 등록해도 됨) — 손가락·펜으로 서명, 등록할 때 그림(PNG)으로 같이 저장
const SignBox = React.forwardRef(function SignBox({ name }, ref) {
  const canvas = useRef(null);
  const drawing = useRef(false);
  const ink = useRef(false);
  const [signed, setSigned] = useState(false);

  useEffect(() => {
    const c = canvas.current;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = c.getBoundingClientRect();
    c.width = width * ratio;
    c.height = height * ratio;
    const ctx = c.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#111';
  }, []);

  const clear = () => {
    const c = canvas.current;
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
    ink.current = false;
    setSigned(false);
  };
  React.useImperativeHandle(ref, () => ({ hasInk: () => ink.current, image: () => canvas.current.toDataURL('image/png'), clear }));

  const point = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const down = (e) => {
    e.preventDefault();
    canvas.current.setPointerCapture(e.pointerId);
    drawing.current = true;
    const ctx = canvas.current.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(...point(e));
  };
  const move = (e) => {
    if (!drawing.current) return;
    const ctx = canvas.current.getContext('2d');
    ctx.lineTo(...point(e));
    ctx.stroke();
    if (!ink.current) {
      ink.current = true;
      setSigned(true);
    }
  };
  const up = () => {
    drawing.current = false;
  };

  return (
    <div className="pf-sign">
      <div className="pf-sign-head">
        <b>고객 서명{name ? ` (${name})` : ''}</b>
        <span className="sub-text">{signed ? '서명됨 — 계약 등록을 누르면 서명완료로 저장됩니다' : '아래 칸에 손가락이나 펜으로 서명해 주세요'}</span>
        <button type="button" className="btn-text" onClick={clear}>
          지우기
        </button>
      </div>
      <canvas ref={canvas} className="pf-sign-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
    </div>
  );
});
