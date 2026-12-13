'use client';
import { useMemo, useState } from 'react';
import { addDays, cap, diffDays, formatDuration, formatLong, formatShort } from '@/lib/dates';
import { applyBilan, hasLog, planForDate, studyQueue, type DayPlan } from '@/lib/planner';
import { ROLE_LABEL, pageRef } from '@/lib/refs';
import type { AppState, Done, Grade, ItemResult, ItemRole, PlanItem } from '@/lib/types';
import { SLOT_LABEL, Seg } from './editors';

const ROLES: ItemRole[] = ['etude', 'recent', 'entretien'];

export function Today({ state, today, update, openBilan }: {
  state: AppState; today: string; update: (fn: (s: AppState) => AppState) => void; openBilan: boolean;
}) {
  const yesterday = addDays(today, -1);
  const yPlan = useMemo(() => planForDate(state, yesterday), [state, yesterday]);
  const yMissing = yPlan.slot && yPlan.items.length > 0 && !hasLog(state, yesterday);
  const [date, setDate] = useState(today);
  const [convert, setConvert] = useState(false);

  const basePlan = useMemo(() => planForDate(state, date), [state, date]);
  const plan = useMemo<DayPlan>(() => {
    if (!convert || !basePlan.slot) return basePlan;
    return planForDate({ ...state, slots: state.slots.map((s) => (s.id === basePlan.slot!.id ? { ...s, kind: 'revision' } : s)) }, date);
  }, [convert, basePlan, state, date]);

  const log = state.logs.find((l) => l.date === date);
  const beforeStart = diffDays(today, state.settings.startDate) < 0;

  return (
    <main>
      <p className="muted small">{date === today ? "Aujourd'hui" : 'Hier'}</p>
      <h1>{cap(formatLong(date))}</h1>

      {beforeStart && (
        <div className="banner">Ton programme commence le <strong>{formatShort(state.settings.startDate)}</strong>. Voici la première séance prévue :</div>
      )}
      {date === today && yMissing && (
        <div className="banner warn row between">
          <span>Le bilan d&apos;hier n&apos;est pas fait.</span>
          <button type="button" onClick={() => setDate(yesterday)}>Faire le bilan d&apos;hier</button>
        </div>
      )}
      {date !== today && (
        <button type="button" className="link" onClick={() => setDate(today)}>← Revenir à aujourd&apos;hui</button>
      )}

      {beforeStart ? <FirstSession state={state} /> : !plan.slot ? (
        <div className="card"><strong>Jour de repos.</strong><p className="muted">Pas de séance prévue. Tu peux changer ta semaine dans l&apos;onglet Semaine.</p></div>
      ) : log ? (
        <LogSummary log={log} />
      ) : (
        <>
          <div className="card">
            <div className="row between">
              <strong>{SLOT_LABEL[plan.slot.kind]} · {formatDuration(plan.slot.minutes)}</strong>
              <span className="chip">{plan.items.length} page{plan.items.length > 1 ? 's' : ''}</span>
            </div>
            {basePlan.suggestConvert && (
              <div className="banner warn small">
                {basePlan.backlog} pages de révision attendent. Tu peux consacrer cette séance à la révision.
                <div><button type="button" className="link" onClick={() => setConvert(!convert)}>{convert ? 'Garder la séance prévue' : 'Faire une séance de révision'}</button></div>
              </div>
            )}
            <PlanList items={plan.items} />
            {plan.backlog > 0 && !basePlan.suggestConvert && <p className="muted small">{plan.backlog} page(s) de révision reportée(s) à la prochaine séance.</p>}
          </div>
          <Bilan key={date + String(convert)} state={state} plan={plan} update={update} defaultOpen={openBilan || date !== today} />
        </>
      )}
    </main>
  );
}

function FirstSession({ state }: { state: AppState }) {
  const first = useMemo(() => {
    for (let i = 0; i < 14; i++) {
      const p = planForDate(state, addDays(state.settings.startDate, i));
      if (p.slot) return p;
    }
    return null;
  }, [state]);
  if (!first?.slot) return null;
  return (
    <div className="card">
      <strong>{cap(formatLong(first.date))} · {SLOT_LABEL[first.slot.kind]} · {formatDuration(first.slot.minutes)}</strong>
      <PlanList items={first.items} />
    </div>
  );
}

export function PlanList({ items }: { items: PlanItem[] }) {
  return (
    <>
      {ROLES.map((role) => {
        const its = items.filter((i) => i.role === role);
        if (!its.length) return null;
        return (
          <div key={role}>
            <h3>{ROLE_LABEL[role]}</h3>
            {its.map((it) => (
              <div key={it.page} className="item">
                <span className="page">p. {it.page}</span>
                <span className="muted small" style={{ textAlign: 'right' }}>{pageRef(it.page)}</span>
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}

function LogSummary({ log }: { log: AppState['logs'][number] }) {
  const done = log.items.filter((i) => i.done !== 'non').length;
  return (
    <div className="card">
      <strong>Bilan fait ✓</strong>
      <p className="muted">{done} page(s) sur {log.items.length} travaillée(s){log.recited ? ', récitées à quelqu’un' : ''}.</p>
      {log.items.map((it) => (
        <div key={it.role + it.page} className="item small">
          <span>p. {it.page} · {ROLE_LABEL[it.role]}</span>
          <span>{it.done === 'non' ? 'pas fait' : it.done}{it.grade ? <> · <GradeChip g={it.grade} /></> : null}</span>
        </div>
      ))}
      {log.note && <p className="small">« {log.note} »</p>}
    </div>
  );
}

export function GradeChip({ g }: { g: Grade }) {
  return <span className={`chip ${g === 'bien' ? 'good' : g === 'moyen' ? 'mid' : 'weak'}`}>{g}</span>;
}

function Bilan({ state, plan, update, defaultOpen }: { state: AppState; plan: DayPlan; update: (fn: (s: AppState) => AppState) => void; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [items, setItems] = useState<ItemResult[]>(plan.items.map((i) => ({ ...i, done: 'fait' as Done })));
  const [recited, setRecited] = useState(false);
  const [note, setNote] = useState('');

  if (!open) return <button type="button" className="primary block" onClick={() => setOpen(true)}>Faire le bilan</button>;

  const set = (k: number, patch: Partial<ItemResult>) => setItems(items.map((it, j) => (j === k ? { ...it, ...patch } : it)));
  const missing = items.some((i) => i.done !== 'non' && !i.grade);
  const hasStudy = plan.slot?.kind !== 'revision';
  const nextStudy = studyQueue(state).find((p) => !items.some((i) => i.page === p));

  const save = () => {
    update((s) => applyBilan(s, { date: plan.date, slotId: plan.slot!.id, items, recited, note: note.trim() || undefined }));
  };

  return (
    <div className="card stack">
      <div className="row between">
        <strong>Bilan</strong>
        <button type="button" className="link small" onClick={() => setItems(items.map((i) => ({ ...i, done: 'fait', grade: 'bien' })))}>Tout fait, tout bien</button>
      </div>
      {items.map((it, k) => (
        <div key={it.role + it.page} className="stack" style={{ borderTop: k ? '1px solid var(--line)' : 'none', paddingTop: k ? 10 : 0 }}>
          <div className="row between"><span><strong>p. {it.page}</strong> <span className="muted small">{ROLE_LABEL[it.role]}</span></span></div>
          <Seg value={it.done} onChange={(d) => set(k, { done: d })} options={[['fait', 'Fait'], ['partiel', 'Partiel'], ['non', 'Pas fait']]} />
          {it.done !== 'non' && (
            <Seg value={it.grade ?? ('' as Grade)} onChange={(g) => set(k, { grade: g })} options={[['faible', 'Faible'], ['moyen', 'Moyen'], ['bien', 'Bien']]} />
          )}
        </div>
      ))}
      {hasStudy && nextStudy && (
        <button type="button" className="link" onClick={() => setItems([...items, { page: nextStudy, role: 'etude', done: 'fait' }])}>
          + J&apos;ai aussi étudié la page {nextStudy}
        </button>
      )}
      <label className="row small"><input type="checkbox" checked={recited} onChange={(e) => setRecited(e.target.checked)} /> Récité à quelqu&apos;un</label>
      <textarea placeholder="Note (passage qui accroche, verset confondu…)" value={note} onChange={(e) => setNote(e.target.value)} />
      {missing && <p className="muted small">Note chaque page travaillée : faible, moyen ou bien.</p>}
      <button type="button" className="primary block" disabled={missing} onClick={save}>Enregistrer le bilan</button>
    </div>
  );
}
