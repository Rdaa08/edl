'use client';
import { useEffect, useMemo, useState } from 'react';
import { addDays, cap, diffDays, formatDuration, formatLong, formatShort } from '@/lib/dates';
import { applyBilan, hasLog, planForDate, studyQueue, type DayPlan } from '@/lib/planner';
import { ROLE_LABEL, pageSegments, segmentText } from '@/lib/refs';
import type { AppState, Grade, ItemResult, ItemRole, PlanItem } from '@/lib/types';
import { SLOT_LABEL } from './editors';

const ROLES: ItemRole[] = ['etude', 'recent', 'entretien'];
const ROLE_HINT: Record<ItemRole, string> = {
  etude: 'Nouvelles pages à travailler et à réciter',
  recent: 'Pages étudiées récemment qui reviennent aujourd’hui',
  entretien: 'Pages solides, pour ne pas les perdre',
};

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
      {date === today && yMissing && (
        <div className="banner warn row between">
          <span>Le bilan d&apos;hier n&apos;est pas fait.</span>
          <button type="button" onClick={() => setDate(yesterday)}>Le faire</button>
        </div>
      )}
      {date !== today && <button type="button" className="link" onClick={() => setDate(today)}>← Revenir à aujourd&apos;hui</button>}

      {beforeStart ? (
        <>
          <Hero label="Bientôt" title={cap(formatLong(date))} sub={`Ton programme commence le ${formatShort(state.settings.startDate)}.`} />
          <FirstSession state={state} />
        </>
      ) : !plan.slot ? (
        <>
          <Hero label={date === today ? "Aujourd'hui" : 'Hier'} title={cap(formatLong(date))} sub="Jour de repos" />
          <div className="card"><p className="muted">Pas de séance prévue. Tu peux changer ta semaine dans l&apos;onglet Semaine.</p></div>
        </>
      ) : log ? (
        <>
          <Hero label={date === today ? "Aujourd'hui" : 'Hier'} title={cap(formatLong(date))} sub={`${SLOT_LABEL[plan.slot.kind]} · ${formatDuration(plan.slot.minutes)}`} done={log.items.filter((i) => i.done !== 'non').length} total={log.items.length} />
          <LogSummary log={log} />
        </>
      ) : (
        <Session key={date + String(convert)} state={state} plan={plan} update={update} isToday={date === today}
          convertBanner={basePlan.suggestConvert ? { backlog: basePlan.backlog, on: convert, toggle: () => setConvert(!convert) } : null}
          focusBilan={openBilan} />
      )}
    </main>
  );
}

function Hero({ label, title, sub, done, total }: { label: string; title: string; sub: string; done?: number; total?: number }) {
  const pct = total ? Math.round(((done ?? 0) / total) * 100) : 0;
  return (
    <div className="hero">
      <div>
        <p className="hero-label">{label}</p>
        <h1>{title}</h1>
        <p className="hero-sub">{sub}</p>
      </div>
      {total ? (
        <div className="ring" style={{ ['--p' as string]: `${pct}` }} aria-label={`${done} sur ${total} pages faites`}>
          <span>{done}/{total}</span>
        </div>
      ) : null}
    </div>
  );
}

function PageRef({ page }: { page: number }) {
  return (
    <div className="pref">
      {pageSegments(page).map((sg) => (
        <div key={sg.surah} className="pref-line">
          <span className="snum">{sg.surah}</span>
          <span><strong>{sg.name}</strong> <span className="muted">· {segmentText(sg)}</span></span>
        </div>
      ))}
    </div>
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
    <>
      <h2>Première séance : {formatLong(first.date)}</h2>
      <p className="muted small">{SLOT_LABEL[first.slot.kind]} · {formatDuration(first.slot.minutes)}</p>
      <PlanList items={first.items} />
    </>
  );
}

export function PlanList({ items }: { items: PlanItem[] }) {
  return (
    <>
      {ROLES.map((role) => {
        const its = items.filter((i) => i.role === role);
        if (!its.length) return null;
        return (
          <section key={role}>
            <h3 className="role-title"><span className={`tag tag-${role}`}>{ROLE_LABEL[role]}</span></h3>
            {its.map((it) => (
              <div key={it.page} className={`pcard role-${role}`}>
                <div className="pbody">
                  <div className="ptitle">Page {it.page}</div>
                  <PageRef page={it.page} />
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </>
  );
}

type Draft = { items: ItemResult[]; recited: boolean; note: string };
const draftKey = (date: string) => `edl-draft-${date}`;

function Session({ state, plan, update, isToday, convertBanner, focusBilan }: {
  state: AppState; plan: DayPlan; update: (fn: (s: AppState) => AppState) => void; isToday: boolean;
  convertBanner: { backlog: number; on: boolean; toggle: () => void } | null; focusBilan: boolean;
}) {
  const [d, setD] = useState<Draft>(() => ({ items: plan.items.map((i) => ({ ...i, done: 'non' })), recited: false, note: '' }));

  // Les cases cochées restent en mémoire sur l'appareil jusqu'à la validation
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey(plan.date));
      if (raw) {
        const saved = JSON.parse(raw) as Draft;
        const same = plan.items.every((p) => saved.items.some((s) => s.page === p.page && s.role === p.role));
        if (same) setD(saved);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.date]);
  useEffect(() => {
    try { localStorage.setItem(draftKey(plan.date), JSON.stringify(d)); } catch {}
  }, [d, plan.date]);
  useEffect(() => {
    if (focusBilan) document.getElementById('valider')?.scrollIntoView({ behavior: 'smooth' });
  }, [focusBilan]);

  const set = (page: number, role: ItemRole, patch: Partial<ItemResult>) =>
    setD((cur) => ({ ...cur, items: cur.items.map((it) => (it.page === page && it.role === role ? { ...it, ...patch } : it)) }));
  const toggle = (it: ItemResult) => set(it.page, it.role, it.done === 'non' ? { done: 'fait' } : { done: 'non', grade: undefined });

  const done = d.items.filter((i) => i.done !== 'non').length;
  const ungraded = d.items.filter((i) => i.done !== 'non' && !i.grade).length;
  const notDone = d.items.length - done;
  const nextStudy = plan.slot!.kind !== 'revision' ? studyQueue(state).find((p) => !d.items.some((i) => i.page === p)) : undefined;

  const save = () => {
    update((s) => applyBilan(s, { date: plan.date, slotId: plan.slot!.id, items: d.items, recited: d.recited, note: d.note.trim() || undefined }));
    try { localStorage.removeItem(draftKey(plan.date)); } catch {}
  };

  return (
    <>
      <Hero label={isToday ? "Aujourd'hui" : 'Hier'} title={cap(formatLong(plan.date))} sub={`${SLOT_LABEL[plan.slot!.kind]} · ${formatDuration(plan.slot!.minutes)}`} done={done} total={d.items.length} />

      {convertBanner && (
        <div className="banner warn small">
          {convertBanner.backlog} pages de révision attendent. Tu peux consacrer cette séance à la révision.
          <div><button type="button" className="link" onClick={convertBanner.toggle}>{convertBanner.on ? 'Garder la séance prévue' : 'Faire une séance de révision'}</button></div>
        </div>
      )}

      <p className="muted small">Coche chaque page dès qu&apos;elle est faite, puis indique comment elle est passée.</p>

      {ROLES.map((role) => {
        const its = d.items.filter((i) => i.role === role);
        if (!its.length) return null;
        return (
          <section key={role}>
            <h3 className="role-title"><span className={`tag tag-${role}`}>{ROLE_LABEL[role]}</span> <span className="muted small">{ROLE_HINT[role]}</span></h3>
            {its.map((it) => {
              const checked = it.done !== 'non';
              return (
                <div key={it.page} className={`pcard role-${role}${checked ? ' checked' : ''}`}>
                  <div className="prow">
                    <button type="button" className={`check${checked ? ' on' : ''}`} aria-pressed={checked} aria-label={checked ? `Décocher la page ${it.page}` : `Cocher la page ${it.page}`} onClick={() => toggle(it)}>
                      {checked ? '✓' : ''}
                    </button>
                    <div className="pbody" onClick={() => toggle(it)}>
                      <div className="ptitle">Page {it.page}</div>
                      <PageRef page={it.page} />
                    </div>
                  </div>
                  {checked && (
                    <div className="pgrade">
                      <div className="grades">
                        {(['faible', 'moyen', 'bien'] as Grade[]).map((g) => (
                          <button key={g} type="button" className={`g g-${g}${it.grade === g ? ' on' : ''}`} onClick={() => set(it.page, it.role, { grade: g })}>
                            {g === 'faible' ? 'Difficile' : g === 'moyen' ? 'Moyen' : 'Bien'}
                          </button>
                        ))}
                      </div>
                      <label className="partial small">
                        <input type="checkbox" checked={it.done === 'partiel'} onChange={(e) => set(it.page, it.role, { done: e.target.checked ? 'partiel' : 'fait' })} /> Faite en partie seulement
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}

      {nextStudy && (
        <button type="button" className="ghost block" onClick={() => setD({ ...d, items: [...d.items, { page: nextStudy, role: 'etude', done: 'fait' }] })}>
          + J&apos;ai aussi étudié la page {nextStudy}
        </button>
      )}

      <div className="card stack" id="valider">
        <div className="row between">
          <strong>Fin de séance</strong>
          <button type="button" className="link small" onClick={() => setD({ ...d, items: d.items.map((i) => ({ ...i, done: 'fait', grade: 'bien' })) })}>Tout fait, tout bien</button>
        </div>
        <label className="row small"><input type="checkbox" checked={d.recited} onChange={(e) => setD({ ...d, recited: e.target.checked })} /> Récité à quelqu&apos;un</label>
        <textarea placeholder="Note (passage qui accroche, verset confondu…)" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />
        {ungraded > 0 && <p className="small muted">Il reste {ungraded} page{ungraded > 1 ? 's' : ''} cochée{ungraded > 1 ? 's' : ''} à noter.</p>}
        <button type="button" className="primary block" disabled={ungraded > 0} onClick={save}>
          {notDone === 0 ? 'Valider la séance' : notDone === d.items.length ? 'Valider : séance non faite' : `Valider (${notDone} page${notDone > 1 ? 's' : ''} non faite${notDone > 1 ? 's' : ''})`}
        </button>
      </div>
    </>
  );
}

function LogSummary({ log }: { log: AppState['logs'][number] }) {
  return (
    <>
      <div className="banner good">Séance validée{log.recited ? ', récitée à quelqu’un' : ''}. Bravo, à demain !</div>
      {log.items.map((it) => (
        <div key={it.role + it.page} className={`pcard role-${it.role}${it.done !== 'non' ? ' checked' : ''}`}>
          <div className="prow">
            <span className={`check${it.done !== 'non' ? ' on' : ''}`}>{it.done !== 'non' ? '✓' : ''}</span>
            <div className="pbody">
              <div className="ptitle">Page {it.page} <span className="muted small">· {ROLE_LABEL[it.role]}{it.done === 'partiel' ? ' · en partie' : ''}</span></div>
              <PageRef page={it.page} />
            </div>
            {it.grade && <GradeChip g={it.grade} />}
          </div>
        </div>
      ))}
      {log.note && <p className="small">« {log.note} »</p>}
    </>
  );
}

export function GradeChip({ g }: { g: Grade }) {
  return <span className={`chip ${g === 'bien' ? 'good' : g === 'moyen' ? 'mid' : 'weak'}`}>{g === 'faible' ? 'difficile' : g}</span>;
}
