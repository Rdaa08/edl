'use client';
import { useState } from 'react';
import { SURAHS } from '@/lib/quran-data';
import { JOURS_COURTS, cap, formatDuration, jourNom } from '@/lib/dates';
import { goalPages } from '@/lib/planner';
import { newId } from '@/lib/defaults';
import type { Goal, GoalKind, Level, Settings, Slot, SlotKind } from '@/lib/types';

export const LEVEL_LABEL: Record<Level, string> = { non: 'Pas apprise', faible: 'Faible', moyen: 'Moyen', bien: 'Bien' };
export const GOAL_LABEL: Record<GoalKind, string> = { consolider: 'Consolider', memoriser: 'Mémoriser', entretenir: 'Entretenir' };
export const SLOT_LABEL: Record<SlotKind, string> = { etude: 'Étude', revision: 'Révision', mixte: 'Mixte' };

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <span className="seg">
      {options.map(([v, l]) => (
        <button key={v} type="button" className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      ))}
    </span>
  );
}

export function SurahSelect({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {SURAHS.map((s) => <option key={s.n} value={s.n}>{s.n}. {s.name}</option>)}
    </select>
  );
}

// ---------- Niveau par sourate ----------
export function LevelsEditor({ levels, onChange }: { levels: Record<number, Level>; onChange: (l: Record<number, Level>) => void }) {
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(114);
  const [lvl, setLvl] = useState<Level>('moyen');
  const apply = () => {
    const next = { ...levels };
    for (let s = Math.min(from, to); s <= Math.max(from, to); s++) next[s] = lvl;
    onChange(next);
  };
  return (
    <div className="stack">
      <div className="card stack">
        <strong>Noter une plage de sourates</strong>
        <div className="row">De <SurahSelect value={from} onChange={setFrom} /></div>
        <div className="row">à <SurahSelect value={to} onChange={setTo} /></div>
        <Seg value={lvl} onChange={setLvl} options={[['non', 'Pas apprise'], ['faible', 'Faible'], ['moyen', 'Moyen'], ['bien', 'Bien']]} />
        <button type="button" className="primary" onClick={apply}>Appliquer</button>
      </div>
      <p className="muted small">Ajuste ensuite sourate par sourate si besoin :</p>
      <div className="surah-list">
        {SURAHS.map((s) => (
          <div key={s.n} className="surah-row">
            <span className="small">{s.n}. {s.name} <span className="muted">p. {s.startPage}</span></span>
            <select value={levels[s.n] ?? 'non'} onChange={(e) => onChange({ ...levels, [s.n]: e.target.value as Level })}>
              {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Objectifs ----------
export function GoalsEditor({ goals, onChange, doneUntil, onDoneUntil }: {
  goals: Goal[]; onChange: (g: Goal[]) => void;
  doneUntil?: Record<string, number>; onDoneUntil?: (d: Record<string, number>) => void;
}) {
  const set = (i: number, patch: Partial<Goal>) => onChange(goals.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  const move = (i: number, d: number) => {
    const n = [...goals];
    const [g] = n.splice(i, 1);
    n.splice(i + d, 0, g);
    onChange(n);
  };
  return (
    <div className="stack">
      {goals.map((g, i) => {
        const [a, b] = goalPages(g);
        return (
          <div key={g.id} className="card stack">
            <div className="row between">
              <strong>Objectif {i + 1}{i === 0 ? ' (prioritaire)' : ''}</strong>
              <span className="row">
                {i > 0 && <button type="button" className="link" onClick={() => move(i, -1)}>Monter</button>}
                <button type="button" className="link" onClick={() => onChange(goals.filter((_, j) => j !== i))}>Supprimer</button>
              </span>
            </div>
            <Seg value={g.kind} onChange={(k) => set(i, { kind: k })} options={[['consolider', 'Consolider'], ['memoriser', 'Mémoriser'], ['entretenir', 'Entretenir']]} />
            <div className="row">De <SurahSelect value={g.fromSurah} onChange={(n) => set(i, { fromSurah: n })} /></div>
            <div className="row">à <SurahSelect value={g.toSurah} onChange={(n) => set(i, { toSurah: n })} /></div>
            <p className="muted small">Pages {a} à {b}, soit {b - a + 1} pages.</p>
            <div className="row">
              <label className="row">Échéance (facultatif)
                <input type="date" value={g.deadline ?? ''} onChange={(e) => set(i, { deadline: e.target.value || undefined })} />
              </label>
              {g.deadline && <button type="button" className="link" onClick={() => set(i, { deadline: undefined })}>Retirer</button>}
            </div>
            {g.kind !== 'entretenir' && onDoneUntil && (
              <label className="row">Déjà repris jusqu&apos;à la page
                <input type="number" min={0} max={b} value={doneUntil?.[g.id] ?? 0}
                  onChange={(e) => onDoneUntil({ ...doneUntil, [g.id]: Number(e.target.value) })} />
                <span className="muted small">(0 = aucune)</span>
              </label>
            )}
          </div>
        );
      })}
      <button type="button" onClick={() => onChange([...goals, { id: newId(), kind: 'consolider', fromSurah: 18, toSurah: 28 }])}>+ Ajouter un objectif</button>
    </div>
  );
}

// ---------- Semaine type ----------
export function SlotsEditor({ slots, onChange }: { slots: Slot[]; onChange: (s: Slot[]) => void }) {
  const set = (i: number, patch: Partial<Slot>) => onChange(slots.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const toggleDay = (i: number, d: number) => {
    const days = slots[i].days.includes(d) ? slots[i].days.filter((x) => x !== d) : [...slots[i].days, d].sort();
    set(i, { days });
  };
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <div className="stack">
      {slots.map((s, i) => (
        <div key={s.id} className="card stack">
          <div className="row between">
            <strong>{SLOT_LABEL[s.kind]} · {formatDuration(s.minutes)}{s.floating ? ' · flottant' : ''}</strong>
            <button type="button" className="link" onClick={() => onChange(slots.filter((_, j) => j !== i))}>Supprimer</button>
          </div>
          <div className="days">
            {order.map((d) => (
              <button key={d} type="button" title={jourNom(d)} className={s.days.includes(d) ? 'on' : ''} onClick={() => toggleDay(i, d)}>{JOURS_COURTS[d]}</button>
            ))}
          </div>
          <div className="row">
            <Seg value={s.kind} onChange={(k) => set(i, { kind: k })} options={[['etude', 'Étude'], ['revision', 'Révision'], ['mixte', 'Mixte']]} />
            <label className="row">Durée <input type="number" min={5} step={5} value={s.minutes} onChange={(e) => set(i, { minutes: Number(e.target.value) })} /> min</label>
          </div>
          <label className="row small">
            <input type="checkbox" checked={s.floating} onChange={(e) => set(i, { floating: e.target.checked })} />
            Flottant : une fois par semaine, le jour est choisi parmi ceux cochés. Il remplace le créneau habituel de ce jour.
          </label>
        </div>
      ))}
      {order.filter((d) => slots.filter((s) => !s.floating && s.days.includes(d)).length > 1).map((d) => (
        <p key={d} className="muted small">{cap(jourNom(d))} : plusieurs créneaux, ils sont additionnés en une seule séance.</p>
      ))}
      <button type="button" onClick={() => onChange([...slots, { id: newId(), days: [6], minutes: 60, kind: 'revision', floating: false }])}>+ Ajouter un créneau</button>
    </div>
  );
}

// ---------- Rythme et rappels ----------
export function RhythmEditor({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  return (
    <div className="card stack">
      <label className="row">Pages nouvelles par heure d&apos;étude
        <input type="number" min={0.5} step={0.5} value={settings.studyPagesPerHour} onChange={(e) => onChange({ ...settings, studyPagesPerHour: Number(e.target.value) })} />
      </label>
      <p className="muted small">Exemple : 1 page par heure = 2 pages pour une séance de 2 h. Une page que tu connais déjà bien compte pour une demi-page.</p>
      <label className="row">Pages révisées par demi-heure
        <input type="number" min={1} step={1} value={settings.reviewPagesPer30} onChange={(e) => onChange({ ...settings, reviewPagesPer30: Number(e.target.value) })} />
      </label>
    </div>
  );
}

export function RemindersEditor({ settings, onChange, showStart = true }: { settings: Settings; onChange: (s: Settings) => void; showStart?: boolean }) {
  return (
    <div className="card stack">
      <label className="row">Rappel de séance <input type="time" value={settings.reminderTime} onChange={(e) => onChange({ ...settings, reminderTime: e.target.value })} /></label>
      <label className="row">Rappel du bilan <input type="time" value={settings.bilanTime} onChange={(e) => onChange({ ...settings, bilanTime: e.target.value })} /></label>
      <label className="row">Fuseau horaire <input value={settings.timezone} onChange={(e) => onChange({ ...settings, timezone: e.target.value })} /></label>
      {showStart && (
        <label className="row">Début du programme <input type="date" value={settings.startDate} onChange={(e) => onChange({ ...settings, startDate: e.target.value })} /></label>
      )}
      <p className="muted small">Une nouvelle journée commence à {settings.dayStartHour} h : un bilan fait à minuit et demi compte pour la veille.</p>
    </div>
  );
}
