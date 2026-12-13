'use client';
import { useMemo } from 'react';
import { addDays, cap, diffDays, formatDuration, formatLong, jourNom, weekKey } from '@/lib/dates';
import { simulate } from '@/lib/planner';
import { pagesWithSurahs } from '@/lib/refs';
import type { AppState } from '@/lib/types';
import { SLOT_LABEL } from './editors';

export function Week({ state, today, update }: { state: AppState; today: string; update: (fn: (s: AppState) => AppState) => void }) {
  const from = diffDays(today, state.settings.startDate) < 0 ? state.settings.startDate : today;
  const { plans } = useMemo(() => simulate(state, from, 14), [state, from]);
  const floating = state.slots.filter((s) => s.floating && s.days.length > 1);
  const weeks = [weekKey(from), addDays(weekKey(from), 7)];

  const choose = (wk: string, slotId: string, day: number) =>
    update((s) => ({ ...s, floatingChoice: { ...s.floatingChoice, [wk]: { ...s.floatingChoice[wk], [slotId]: day } } }));
  const toggleUnavailable = (d: string) =>
    update((s) => ({ ...s, unavailable: s.unavailable.includes(d) ? s.unavailable.filter((x) => x !== d) : [...s.unavailable, d] }));

  return (
    <main>
      <h1>Ma semaine</h1>
      {floating.map((slot) => (
        <div key={slot.id} className="card stack">
          <strong>Séance flottante · {SLOT_LABEL[slot.kind]} {formatDuration(slot.minutes)}</strong>
          {weeks.map((wk, i) => (
            <div key={wk} className="row">
              <span className="small" style={{ minWidth: 110 }}>{i === 0 ? 'Cette semaine' : 'Semaine prochaine'}</span>
              <select value={state.floatingChoice[wk]?.[slot.id] ?? slot.days[0]} onChange={(e) => choose(wk, slot.id, Number(e.target.value))}>
                {slot.days.map((d) => <option key={d} value={d}>{jourNom(d)}</option>)}
              </select>
            </div>
          ))}
        </div>
      ))}
      <p className="muted small">Les pages des jours à venir sont une prévision : elles bougent selon tes bilans.</p>
      {plans.map((p) => {
        const off = state.unavailable.includes(p.date);
        const by = (r: string) => p.items.filter((i) => i.role === r).map((i) => i.page);
        return (
          <div key={p.date} className="card">
            <div className="row between">
              <strong>{p.date === today ? "Aujourd'hui" : cap(formatLong(p.date))}</strong>
              <button type="button" className="link small" onClick={() => toggleUnavailable(p.date)}>{off ? 'Remettre' : 'Indisponible'}</button>
            </div>
            {off ? <p className="muted small">Indisponible</p> : !p.slot ? <p className="muted small">Repos</p> : (
              <>
                <p className="small">{SLOT_LABEL[p.slot.kind]} · {formatDuration(p.slot.minutes)}</p>
                {by('etude').length > 0 && <p className="small muted">Étude {pagesWithSurahs(by('etude'))}</p>}
                {by('recent').length > 0 && <p className="small muted">Révision {pagesWithSurahs(by('recent'))}</p>}
                {by('entretien').length > 0 && <p className="small muted">Entretien {pagesWithSurahs(by('entretien'))}</p>}
              </>
            )}
          </div>
        );
      })}
    </main>
  );
}
