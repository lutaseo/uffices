import React from 'react';
import { MOLD_ROOMS, PAINT_PLACES, isMoldLine, moldLineName } from '../constants.js';

// [신화탄성] 시공범위 — 신화탄성 계약서 양식(paintDoc)으로 쓴 계약의 시공 내용을 계약서 그대로 자세히
//   제품마다 시공장소(베란다·대피실·세탁실·실외기실) · 품질보증 · 구역
//   곰팡이방지 살균시공(드레스룸·펜트리, 유상/서비스) + 비고 · AS 보장범위
//   계약 상세(사무실)와 기사모바일 계약 상세에서 같이 씀
const mark = (on) => (on ? '☑' : '☐');

export default function PaintScope({ contract: c }) {
  const lines = c?.lineItems || [];
  const products = lines.filter((l) => !isMoldLine(l));
  return (
    <div className="paint-scope">
      {products.length > 0 && (
        <table className="paint-scope-table">
          <thead>
            <tr>
              <th>제품</th>
              <th>시공장소</th>
              <th>품질보증</th>
              <th>구역</th>
            </tr>
          </thead>
          <tbody>
            {products.map((l, i) => (
              <tr key={i}>
                <td>
                  <strong>{l.name}</strong>
                  {l.qty > 1 && ` x${l.qty}`}
                  {l.detail && <div className="pre-wrap paint-scope-detail">{l.detail}</div>}
                </td>
                <td>
                  {(l.places || []).length ? (
                    <div className="paint-scope-places">
                      {PAINT_PLACES.filter((p) => l.places.includes(p)).map((p) => (
                        <span key={p}>{p}</span>
                      ))}
                    </div>
                  ) : (
                    <span className="sub-text">-</span>
                  )}
                </td>
                <td className="nowrap">{l.warranty ? `A/S ${l.warranty}` : '-'}</td>
                <td className="nowrap">{l.zone || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="paint-scope-row">
        <b>곰팡이방지 살균시공</b>
        <div className="paint-scope-vals">
        {MOLD_ROOMS.map((room) => {
          const l = lines.find((x) => x.name === moldLineName(room));
          return (
            <span key={room} className={l ? 'on' : ''}>
              {mark(!!l)} {room}
              {l?.detail && ` (${l.detail})`}
            </span>
          );
        })}
        </div>
      </div>
      {c.moldNote && (
        <div className="paint-scope-row">
          <b>곰팡이방지 비고</b>
          <div className="paint-scope-vals"><span className="on pre-wrap">{c.moldNote}</span></div>
        </div>
      )}
      <div className="paint-scope-row">
        <b>AS 보장범위</b>
        <div className="paint-scope-vals"><span className={c.asCoverage ? 'on' : ''}>{mark(!!c.asCoverage)} 곰팡이, 들뜸 AS보장</span></div>
      </div>
    </div>
  );
}
