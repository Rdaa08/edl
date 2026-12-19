'use client';
import { useEffect, useMemo, useState } from 'react';
import { addDays, cap, diffDays, formatDuration, formatLong, formatShort } from '@/lib/dates';
import { applyBilan, completeBilan, complementPlan, hasLog, slotLabel, isExtra, planExtra, planForDate, roleForPage, studyQueue, type DayPlan, type ExtraChoice } from '@/lib/planner';
import { ROLE_LABEL, pageSegments, segmentText } from '@/lib/refs';
import { newId } from '@/lib/defaults';
import type { AppState, Grade, ItemResult, ItemRole, LogEntry, PlanItem } from '@/lib/types';
import { SLOT_LABEL, Seg } from './editors';

const ROLES: ItemRole[] = ['etude', 'recent', 'entretien'];
const GRADES: [Grade, string][] = [['faible', 'Difficile'], ['moyen', 'Moyen'], ['bien', 'Bien']];
type Update = (fn: (s: AppState) => AppState) => void;

export function Today({ state, today, update, openBilan }: {
  state: AppState; today: string; update: Update; openBilan: boolean;
}) {
  const yesterday = addDays(today, -1);
  const yPlan = useMemo(() => planForDate(state, yesterday), [state, yesterday]);
  const yMissing = yPlan.slot && yPlan.items.length > 0 && !hasLog(state, yesterday);
  const [date, setDate] = useState(today);
  const [convert, setConvert] = useState(false);
  const [extra, setExtra] = useState(false);

  const basePlan = useMemo(() => planForDate(state, date), [state, date]);
  const plan = useMemo<DayPlan>(() => {
    if (!convert || !basePlan.slot) return basePlan;
    const ids = basePlan.slot.id.split('+');
    return planForDate({ ...state, slots: state.slots.map((s) => (ids.includes(s.id) ? { ...s, kind: 'revision' } : s)) }, date);
  }, [convert, basePlan, state, date]);

  const log = state.logs.find((l) => l.date === date && !isExtra(l));
  const rest = useMemo(() => (log ? complementPlan(state, date, log) : null), [state, date, log]);
  const extras = state.logs.filter((l) => l.date === date && isExtra(l));
  const beforeStart = diffDays(today, state.settings.startDate) < 0;
  const label = date === today ? "Aujourd'hui" : 'Hier';

  if (extra) {
    return <main><ExtraSession state={state} today={today} update={update} close={() => setExtra(false)} /></main>;
  }

  const extraButton = !beforeStart && (
    <button type="button" className="ghost block" onClick={() => setExtra(true)}>+ Séance en plus</button>
  );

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
          <Hero label={label} title={cap(formatLong(date))} sub="Jour de repos" />
          <p className="muted small">Pas de séance prévue. Tu as du temps quand même ? Ajoute une séance en plus.</p>
          {extraButton}
        </>
      ) : log && rest ? (
        <>
          <div className="banner">Ta semaine type a changé : une partie de la séance reste à faire. Ce que tu as déjà validé est gardé.</div>
          <Session key={date + 'rest'} state={state} plan={rest} update={update} isToday={date === today}
            convertBanner={null} focusBilan={openBilan} after={null}
            onSave={(entry) => update((s) => completeBilan(s, log, entry, plan.slot!.id))} />
          <LogSummary log={log} />
        </>
      ) : log ? (
        <>
          <Hero label={label} title={cap(formatLong(date))} sub={slotLabel(plan.slot)} done={log.items.filter((i) => i.done !== 'non').length} total={log.items.length} />
          <div className="banner good">Séance validée{log.recited ? ', récitée à quelqu’un' : ''}. Bravo !</div>
          {extraButton}
          <LogSummary log={log} />
        </>
      ) : (
        <>
          <Session key={date + String(convert)} state={state} plan={plan} update={update} isToday={date === today}
            convertBanner={basePlan.suggestConvert ? { backlog: basePlan.backlog, on: convert, toggle: () => setConvert(!convert) } : null}
            focusBilan={openBilan} after={date === today ? extraButton : null} />
        </>
      )}

      {extras.length > 0 && (
        <>
          <h3>Séance{extras.length > 1 ? 's' : ''} en plus</h3>
          {extras.map((l) => <LogSummary key={l.slotId} log={l} compact />)}
        </>
      )}
      {plan.slot && !log && !beforeStart && <div className="savebar-space" />}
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
      <p className="muted small">{slotLabel(first.slot)}</p>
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
                <div className="ptitle">Page {it.page}</div>
                <PageRef page={it.page} />
              </div>
            ))}
          </section>
        );
      })}
    </>
  );
}

// ---------- Saisie d'une séance (prévue ou ponctuelle) ----------

type Draft = { items: ItemResult[]; recited: boolean; note: string };
const draftKey = (date: string) => `edl-draft-${date}`;
const toDraft = (items: PlanItem[]): Draft => ({ items: items.map((i) => ({ ...i, done: 'non' })), recited: false, note: '' });

/** Liste des pages à cocher et à noter, avec la barre de validation collée en bas de l'écran. */
function SessionItems({ d, setD, onSave, removable, extraAction, requireDone }: {
  d: Draft; setD: (fn: (d: Draft) => Draft) => void; onSave: () => void; removable?: boolean; extraAction?: React.ReactNode;
  /** Séance ponctuelle : au moins une page doit être faite */
  requireDone?: boolean;
}) {
  const set = (page: number, role: ItemRole, patch: Partial<ItemResult>) =>
    setD((cur) => ({ ...cur, items: cur.items.map((it) => (it.page === page && it.role === role ? { ...it, ...patch } : it)) }));
  const toggle = (it: ItemResult) => set(it.page, it.role, it.done === 'non' ? { done: 'fait' } : { done: 'non', grade: undefined });
  const remove = (it: ItemResult) => setD((cur) => ({ ...cur, items: cur.items.filter((x) => !(x.page === it.page && x.role === it.role)) }));

  const done = d.items.filter((i) => i.done !== 'non').length;
  const ungraded = d.items.filter((i) => i.done !== 'non' && !i.grade).length;
  const notDone = d.items.length - done;

  return (
    <>
      {ROLES.map((role) => {
        const its = d.items.filter((i) => i.role === role);
        if (!its.length) return null;
        return (
          <section key={role}>
            <h3 className="role-title"><span className={`tag tag-${role}`}>{ROLE_LABEL[role]}</span></h3>
            {its.map((it) => {
              const checked = it.done !== 'non';
              return (
                <div key={it.page} className={`pcard role-${role}${checked ? ' checked' : ''}`}>
                  <div className="prow">
                    <button type="button" className={`check${checked ? ' on' : ''}`} aria-pressed={checked} aria-label={checked ? `Décocher la page ${it.page}` : `Cocher la page ${it.page}`} onClick={() => toggle(it)}>
                      {checked ? '✓' : ''}
                    </button>
                    <div className="pbody" onClick={() => toggle(it)}>
                      <div className="ptitle">Page {it.page}{it.done === 'partiel' && <span className="muted small"> · en partie</span>}</div>
                      <PageRef page={it.page} />
                    </div>
                    {removable && <button type="button" className="x" aria-label={`Retirer la page ${it.page}`} onClick={() => remove(it)}>×</button>}
                  </div>
                  <div className="grades">
                    {GRADES.map(([g, l]) => (
                      <button key={g} type="button" className={`g g-${g}${it.grade === g ? ' on' : ''}`}
                        onClick={() => set(it.page, it.role, { grade: g, done: it.done === 'non' ? 'fait' : it.done })}>{l}</button>
                    ))}
                    {checked && (
                      <button type="button" className={`g g-part${it.done === 'partiel' ? ' on' : ''}`} aria-pressed={it.done === 'partiel'}
                        onClick={() => set(it.page, it.role, { done: it.done === 'partiel' ? 'fait' : 'partiel' })}>En partie</button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}

      {extraAction}

      <details className="card note">
        <summary>Note et récitation{d.recited || d.note ? ' ✓' : ''}</summary>
        <label className="row small"><input type="checkbox" checked={d.recited} onChange={(e) => setD((c) => ({ ...c, recited: e.target.checked }))} /> Récité à quelqu&apos;un</label>
        <textarea placeholder="Passage qui accroche, verset confondu…" value={d.note} onChange={(e) => setD((c) => ({ ...c, note: e.target.value }))} />
      </details>

      <div className="savebar">
        <div className="savebar-in">
          <button type="button" className="allgood" onClick={() => setD((c) => ({ ...c, items: c.items.map((i) => ({ ...i, done: 'fait', grade: 'bien' })) }))}>Tout bien</button>
          <button type="button" className="primary" disabled={ungraded > 0 || d.items.length === 0 || (requireDone && done === 0)} onClick={onSave}>
            {requireDone && done === 0 ? 'Coche les pages faites' : ungraded > 0 ? `${ungraded} page${ungraded > 1 ? 's' : ''} à noter` : notDone === 0 ? 'Valider la séance' : notDone === d.items.length ? 'Valider : rien fait' : `Valider (${notDone} non faite${notDone > 1 ? 's' : ''})`}
          </button>
        </div>
      </div>
    </>
  );
}

function Session({ state, plan, update, isToday, convertBanner, focusBilan, after, onSave }: {
  state: AppState; plan: DayPlan; update: Update; isToday: boolean; after: React.ReactNode;
  onSave?: (entry: LogEntry) => void;
  convertBanner: { backlog: number; on: boolean; toggle: () => void } | null; focusBilan: boolean;
}) {
  const [d, setDraft] = useState<Draft>(() => toDraft(plan.items));
  const setD = (fn: (d: Draft) => Draft) => setDraft(fn);

  // Les pages cochées restent en mémoire sur l'appareil jusqu'à la validation
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey(plan.date));
      if (raw) {
        const saved = JSON.parse(raw) as Draft;
        const same = plan.items.every((p) => saved.items.some((s) => s.page === p.page && s.role === p.role));
        if (same) setDraft(saved);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.date]);
  useEffect(() => {
    try { localStorage.setItem(draftKey(plan.date), JSON.stringify(d)); } catch {}
  }, [d, plan.date]);
  useEffect(() => {
    if (focusBilan) window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  }, [focusBilan]);

  const done = d.items.filter((i) => i.done !== 'non').length;
  const nextStudy = plan.slot!.kind !== 'revision' ? studyQueue(state).find((p) => !d.items.some((i) => i.page === p)) : undefined;

  const save = () => {
    const entry: LogEntry = { date: plan.date, slotId: plan.slot!.id, items: d.items, recited: d.recited, note: d.note.trim() || undefined };
    if (onSave) onSave(entry); else update((s) => applyBilan(s, entry));
    try { localStorage.removeItem(draftKey(plan.date)); } catch {}
  };

  return (
    <>
      <Hero label={isToday ? "Aujourd'hui" : 'Hier'} title={cap(formatLong(plan.date))} sub={slotLabel(plan.slot!)} done={done} total={d.items.length} />

      {convertBanner && (
        <div className="banner warn small">
          {convertBanner.backlog} pages de révision attendent. Tu peux consacrer cette séance à la révision.
          <div><button type="button" className="link" onClick={convertBanner.toggle}>{convertBanner.on ? 'Garder la séance prévue' : 'Faire une séance de révision'}</button></div>
        </div>
      )}

      <SessionItems d={d} setD={setD} onSave={save} extraAction={(
        <>
          {nextStudy && (
            <button type="button" className="ghost block" onClick={() => setD((c) => ({ ...c, items: [...c.items, { page: nextStudy, role: 'etude', done: 'fait' }] }))}>
              + J&apos;ai aussi étudié la page {nextStudy}
            </button>
          )}
          {after}
        </>
      )} />
    </>
  );
}

// ---------- Séance en plus ----------

const MINUTES = [15, 30, 45, 60, 90, 120];

function ExtraSession({ state, today, update, close }: { state: AppState; today: string; update: Update; close: () => void }) {
  const [date, setDate] = useState(today);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [choice, setChoice] = useState<ExtraChoice | undefined>(undefined);
  const [d, setD] = useState<Draft | null>(null);
  const [addPage, setAddPage] = useState('');
  const [addErr, setAddErr] = useState('');

  const plan = useMemo(() => (minutes ? planExtra(state, date, minutes, choice) : null), [state, date, minutes, choice]);
  // Nouvelle proposition quand le temps, le type ou le jour change (pas à chaque synchronisation)
  useEffect(() => {
    setD(minutes ? toDraft(planExtra(state, date, minutes, choice).items) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minutes, choice?.goalId, choice?.kind, date]);

  const add = () => {
    const page = Number(addPage);
    if (!Number.isInteger(page) || page < 1 || page > 604) { setAddErr('Indique un numéro de page entre 1 et 604.'); return; }
    const role = roleForPage(state, page);
    if (!role) { setAddErr(`La page ${page} n'est dans aucun de tes objectifs. Ajoute-la d'abord dans les réglages.`); return; }
    if (d?.items.some((i) => i.page === page)) { setAddErr(`La page ${page} est déjà dans la liste.`); return; }
    setD((c) => ({ ...(c ?? toDraft([])), items: [...(c?.items ?? []), { page, role, done: 'fait' }] }));
    setAddPage('');
    setAddErr('');
  };

  const save = () => {
    if (!d || !plan) return;
    update((s) => applyBilan(s, {
      date, slotId: `extra-${newId()}`, extra: { minutes: minutes!, kind: plan.choice.kind, goalId: plan.choice.goalId },
      items: d.items, recited: d.recited, note: d.note.trim() || undefined,
    }));
    close();
  };

  return (
    <>
      <button type="button" className="link" onClick={close}>← Retour</button>
      <div className="hero">
        <div>
          <p className="hero-label">Séance en plus</p>
          <h1>{minutes ? `${formatDuration(minutes)} de ${plan?.choice.kind === 'etude' ? 'étude' : 'révision'}` : 'Combien de temps as-tu ?'}</h1>
          <p className="hero-sub">{date === today ? "Aujourd'hui" : cap(formatLong(date))}</p>
        </div>
      </div>

      <div className="chips" role="group" aria-label="Temps disponible">
        {MINUTES.map((m) => (
          <button key={m} type="button" className={`g${minutes === m ? ' on-accent' : ''}`} onClick={() => { setMinutes(m); setChoice(undefined); }}>{formatDuration(m)}</button>
        ))}
      </div>
      <div className="row small muted" style={{ marginTop: 8 }}>
        <span>Séance faite</span>
        <Seg value={date === today ? 'auj' : 'hier'} options={[['auj', "aujourd'hui"], ['hier', 'hier']]} onChange={(v) => setDate(v === 'auj' ? today : addDays(today, -1))} />
      </div>

      {plan && d && (
        <>
          <h3>Sur quoi travailler ?</h3>
          <div className="chips" role="group" aria-label="Objectif">
            {plan.options.map((o) => {
              const on = o.goalId === plan.choice.goalId && o.kind === plan.choice.kind;
              const rec = o.goalId === plan.suggested.goalId && o.kind === plan.suggested.kind;
              return (
                <button key={o.goalId + o.kind} type="button" className={`g opt${on ? ' on-accent' : ''}`} aria-pressed={on}
                  onClick={() => setChoice({ goalId: o.goalId, kind: o.kind })}>
                  {o.label}{rec && <span className="rec"> · conseillé</span>}
                </button>
              );
            })}
          </div>
          <p className="small muted"><strong>Conseil :</strong> {plan.reason}</p>
          {plan.choice.kind === 'etude' && minutes! < 60 / state.settings.studyPagesPerHour && plan.items.length > 0 && (
            <p className="small muted">À ton rythme, une page prend plus de {formatDuration(minutes!)} : commence-la et touche « En partie » si tu ne la finis pas.</p>
          )}
          {plan.items.length === 0 && <p className="muted small">Rien à proposer dans cet objectif pour le moment. Choisis-en un autre, ou ajoute une page à la main.</p>}

          <SessionItems d={d} setD={(fn) => setD((c) => fn(c ?? toDraft([])))} onSave={save} removable requireDone extraAction={(
            <div className="card stack">
              <strong className="small">Tu as fait autre chose ? Ajoute la page</strong>
              <div className="row">
                <input type="number" inputMode="numeric" min={1} max={604} placeholder="N° de page" value={addPage}
                  onChange={(e) => setAddPage(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
                <button type="button" onClick={() => add()}>Ajouter</button>
              </div>
              {addErr && <p className="err small">{addErr}</p>}
            </div>
          )} />
          <div className="savebar-space" />
        </>
      )}
    </>
  );
}

function LogSummary({ log, compact }: { log: LogEntry; compact?: boolean }) {
  const done = log.items.filter((it) => it.done !== 'non');
  if (compact) {
    return (
      <div className="card">
        <div className="row between">
          <strong>{log.extra ? `${formatDuration(log.extra.minutes)} · ${SLOT_LABEL[log.extra.kind]}` : 'Séance'}</strong>
          <span className="muted small">{done.length} page{done.length > 1 ? 's' : ''}</span>
        </div>
        <div className="row small" style={{ marginTop: 6 }}>
          {done.map((it) => <span key={it.role + it.page}>p. {it.page} {it.grade && <GradeChip g={it.grade} />}</span>)}
        </div>
        {log.note && <p className="small muted">« {log.note} »</p>}
      </div>
    );
  }
  return (
    <>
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
