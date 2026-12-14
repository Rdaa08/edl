// Calculs du groupe : résumé de chaque membre, tableau du bilan et événements à annoncer. Fonctions pures, testables.
import { addDays, diffDays, weekKey, weekday } from './dates';
import { dueReviews, forecast, goalLabel, goalPages, reviewCapacity, slotForDate, streak } from './planner';
import { SURAHS } from './quran-data';
import type { AppState, Grade } from './types';

export type MemberStatus = 'a_jour' | 'retard' | 'alerte' | 'pas_commence';

export type GoalSummary = { label: string; kind: string; studied: number; total: number; pct: number; end: string | null; onTrack: boolean | null; deadline?: string };

export type MemberSummary = {
  status: MemberStatus;
  streak: number;
  /** Semaine en cours (lundi → aujourd'hui) */
  weekPlanned: number;
  weekDone: number;
  weekStudied: number;
  goals: GoalSummary[];
  lastActivity: string | null;
  /** Séances prévues manquées de suite avant aujourd'hui */
  missedRun: number;
};

const doneOn = (s: AppState, d: string) => s.logs.some((l) => l.date === d && l.items.some((it) => it.done !== 'non'));

/** Séances prévues non faites de suite, en remontant depuis la veille. Renvoie le nombre et la plus ancienne date manquée. */
export function missedRun(state: AppState, today: string): { n: number; first: string | null } {
  let n = 0;
  let first: string | null = null;
  for (let i = 1; i <= 60; i++) {
    const d = addDays(today, -i);
    if (diffDays(d, state.settings.startDate) < 0) break;
    if (!slotForDate(state, d)) continue;
    if (doneOn(state, d)) break;
    n++;
    first = d;
  }
  return { n, first };
}

function goalSummaries(state: AppState, today: string): GoalSummary[] {
  return forecast(state, today).map((f) => ({
    label: goalLabel(f.goal), kind: f.goal.kind, studied: f.studied, total: f.total,
    pct: Math.round((f.studied / Math.max(1, f.total)) * 100),
    end: f.actualEnd ?? f.plannedEnd, onTrack: f.onTrack, deadline: f.goal.deadline,
  }));
}

export function memberSummary(state: AppState | null, today: string): MemberSummary {
  const empty: MemberSummary = { status: 'pas_commence', streak: 0, weekPlanned: 0, weekDone: 0, weekStudied: 0, goals: [], lastActivity: null, missedRun: 0 };
  if (!state?.setupDone) return empty;
  const monday = weekKey(today);
  let weekPlanned = 0;
  let weekDone = 0;
  for (let d = monday; diffDays(d, today) <= 0; d = addDays(d, 1)) {
    if (slotForDate(state, d)) weekPlanned++;
    if (doneOn(state, d)) weekDone++;
  }
  const weekStudied = state.logs
    .filter((l) => diffDays(l.date, monday) >= 0 && diffDays(l.date, today) <= 0)
    .reduce((n, l) => n + l.items.filter((it) => it.role === 'etude' && it.done === 'fait').length, 0);
  const missed = missedRun(state, today).n;
  const backlog = dueReviews(state, today).length;
  const started = diffDays(today, state.settings.startDate) >= 0;
  const status: MemberStatus = !started ? 'pas_commence'
    : missed >= 3 ? 'alerte'
    : missed >= 1 || backlog > reviewCapacity(state.settings, 30) * 2 ? 'retard'
    : 'a_jour';
  const last = state.logs.length ? state.logs[state.logs.length - 1].date : null;
  return { status, streak: streak(state, today), weekPlanned, weekDone, weekStudied, goals: goalSummaries(state, today), lastActivity: last, missedRun: missed };
}

export type BilanRow = {
  planned: number;
  done: number;
  extras: number;
  studied: number;
  revised: number;
  grades: Record<Grade, number>;
  streak: number;
  missedMax: number;
  goals: GoalSummary[];
};

/** Tableau du bilan de groupe pour un membre, du `from` au `to` inclus. */
export function bilanRow(state: AppState | null, from: string, to: string): BilanRow | null {
  if (!state?.setupDone) return null;
  let planned = 0;
  let done = 0;
  let run = 0;
  let missedMax = 0;
  for (let d = from; diffDays(d, to) <= 0; d = addDays(d, 1)) {
    const slot = slotForDate(state, d);
    if (slot) planned++;
    if (doneOn(state, d)) { done++; run = 0; } else if (slot) { run++; missedMax = Math.max(missedMax, run); }
  }
  const logs = state.logs.filter((l) => diffDays(l.date, from) >= 0 && diffDays(l.date, to) <= 0);
  const grades: Record<Grade, number> = { bien: 0, moyen: 0, faible: 0 };
  let studied = 0;
  let revised = 0;
  for (const l of logs) {
    for (const it of l.items) {
      if (it.done === 'non') continue;
      if (it.role === 'etude') { if (it.done === 'fait') studied++; } else revised++;
      if (it.grade) grades[it.grade]++;
    }
  }
  return {
    planned, done, extras: logs.filter((l) => l.slotId.startsWith('extra')).length, studied, revised, grades,
    streak: streak(state, to), missedMax, goals: goalSummaries(state, to),
  };
}

/** Période du bilan : les 7 jours qui finissent le jour du bilan (le plus récent, aujourd'hui compris). */
export function bilanPeriod(today: string, bilanDay: number, weeksBack = 0): { from: string; to: string } {
  let to = today;
  while (weekday(to) !== bilanDay) to = addDays(to, -1);
  to = addDays(to, -7 * weeksBack);
  return { from: addDays(to, -6), to };
}

export type DetectedEvent = { key: string; kind: 'lancee' | 'sourate' | 'semaine' | 'alerte'; text: string };

const MILESTONES = [7, 14, 30, 60, 90];

/** Événements à annoncer au groupe pour un membre. Chaque clé est unique : un événement n'est envoyé qu'une fois. */
export function detectEvents(state: AppState | null, userId: string, name: string, today: string, minutes: number): DetectedEvent[] {
  if (!state?.setupDone || diffDays(today, state.settings.startDate) < 0) return [];
  const out: DetectedEvent[] = [];

  // Bonne lancée : 7, 14, 30… séances de suite
  const n = streak(state, today);
  if (MILESTONES.includes(n)) {
    let lastDone = today;
    while (!doneOn(state, lastDone) && diffDays(today, lastDone) < 30) lastDone = addDays(lastDone, -1);
    out.push({ key: `lancee:${userId}:${n}:${lastDone}`, kind: 'lancee', text: `${name} enchaîne ${n} séances de suite sans en manquer une. Belle lancée !` });
  }

  // Sourate terminée : toutes ses pages de l'objectif sont étudiées, la dernière dans les 3 derniers jours
  const recent = new Set<number>();
  for (const l of state.logs) {
    if (diffDays(today, l.date) > 3) continue;
    for (const it of l.items) if (it.role === 'etude' && it.done === 'fait') recent.add(it.page);
  }
  if (recent.size) {
    for (const g of state.goals) {
      if (g.kind === 'entretenir') continue;
      const [a, b] = goalPages(g);
      for (let s = Math.min(g.fromSurah, g.toSurah); s <= Math.max(g.fromSurah, g.toSurah); s++) {
        const sr = SURAHS[s - 1];
        const lo = Math.max(a, sr.startPage);
        const hi = Math.min(b, sr.endPage);
        let all = true;
        let touched = false;
        for (let p = lo; p <= hi; p++) {
          const st = state.pages[p]?.status;
          if (st !== 'revision' && st !== 'entretien') { all = false; break; }
          if (recent.has(p)) touched = true;
        }
        if (all && touched) out.push({ key: `sourate:${userId}:${s}`, kind: 'sourate', text: `${name} a terminé la sourate ${sr.name} (${s}). Machallah !` });
      }
    }
  }

  // Semaine sans faute : annoncée le lundi à partir de 9 h pour la semaine écoulée
  if (weekday(today) === 1 && minutes >= 9 * 60) {
    const from = addDays(today, -7);
    const logs = state.logs.filter((l) => diffDays(l.date, from) >= 0 && diffDays(l.date, today) < 0);
    const did = logs.some((l) => l.items.some((it) => it.done !== 'non'));
    const weak = logs.some((l) => l.items.some((it) => it.done !== 'non' && it.grade === 'faible'));
    if (did && !weak && diffDays(from, state.settings.startDate) >= 0) {
      out.push({ key: `semaine:${userId}:${from}`, kind: 'semaine', text: `${name} a fait une semaine sans aucune page difficile.` });
    }
  }

  // Alerte : 3 séances prévues manquées de suite
  const miss = missedRun(state, today);
  if (miss.n >= 3 && miss.first) {
    out.push({ key: `alerte:${userId}:${miss.first}`, kind: 'alerte', text: `${name} n'a pas fait ses 3 dernières séances prévues. Un mot d'encouragement ?` });
  }
  return out;
}
