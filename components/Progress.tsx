'use client';
import { useMemo } from 'react';
import { formatShort } from '@/lib/dates';
import { forecast, streak } from '@/lib/planner';
import { PAGE_COUNT, SURAHS } from '@/lib/quran-data';
import { pageRef } from '@/lib/refs';
import type { AppState } from '@/lib/types';
import { GOAL_LABEL } from './editors';
import { GradeChip } from './Today';

export function Progress({ state, today, title = 'Progression' }: { state: AppState; today: string; title?: string }) {
  const fc = useMemo(() => forecast(state, today), [state, today]);
  const st = useMemo(() => streak(state, today), [state, today]);
  const weak = useMemo(() => {
    const out: number[] = [];
    for (let p = 1; p <= PAGE_COUNT; p++) {
      const s = state.pages[p];
      if (s && s.status !== 'hors' && s.grade === 'faible') out.push(p);
    }
    return out.slice(0, 20);
  }, [state]);

  return (
    <>
      <h1>{title}</h1>
      <div className="card row between">
        <span>Série de séances faites</span><strong>{st}</strong>
      </div>
      {fc.map((f) => {
        const pct = Math.round((f.studied / f.total) * 100);
        return (
          <div key={f.goal.id} className="card stack">
            <strong>{GOAL_LABEL[f.goal.kind]} {SURAHS[f.goal.fromSurah - 1].name} → {SURAHS[f.goal.toSurah - 1].name}</strong>
            {f.goal.kind !== 'entretenir' ? (
              <>
                <div className="bar"><div style={{ width: `${pct}%` }} /></div>
                <span className="small">{f.studied} / {f.total} pages reprises ({pct} %)</span>
                {f.actualRate !== null && <span className="small muted">Rythme réel : {f.actualRate.toFixed(1)} pages par semaine</span>}
                <span className="small">
                  Fin estimée : <strong>{(f.actualEnd ?? f.plannedEnd) ? formatShort((f.actualEnd ?? f.plannedEnd)!) : 'indéterminée'}</strong>
                  {f.goal.deadline && f.onTrack !== null && (f.onTrack
                    ? <> <span className="chip good">dans les temps</span></>
                    : <> <span className="chip weak">en retard sur le {formatShort(f.goal.deadline)}</span></>)}
                </span>
              </>
            ) : (
              <span className="small muted">{f.total} pages entretenues en continu.</span>
            )}
          </div>
        );
      })}

      <h2>Les 604 pages</h2>
      <div className="card">
        <div className="grid604">
          {Array.from({ length: PAGE_COUNT }, (_, i) => {
            const s = state.pages[i + 1];
            return <span key={i} title={`p. ${i + 1} · ${pageRef(i + 1)}`} className={`s-${s?.status ?? 'hors'}${s?.grade === 'faible' && s.status !== 'hors' ? ' g-faible' : ''}`} />;
          })}
        </div>
        <p className="legend small muted" style={{ marginTop: 10 }}>
          <span style={{ background: '#bfae86' }} />à étudier
          <span style={{ background: 'var(--mid)' }} />en révision
          <span style={{ background: 'var(--good)' }} />entretien
          <span style={{ background: 'var(--line)', opacity: .45 }} />hors objectif
        </p>
      </div>

      {weak.length > 0 && (
        <>
          <h2>Pages à surveiller</h2>
          <div className="card">
            {weak.map((p) => (
              <div key={p} className="item small"><span className="page">p. {p}</span><span className="muted">{pageRef(p)}</span><GradeChip g="faible" /></div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
