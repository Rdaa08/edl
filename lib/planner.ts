import { PAGES, PAGE_COUNT, SURAHS } from './quran-data';
import { addDays, diffDays, weekKey, weekday } from './dates';
import type { AppState, Goal, Grade, ItemResult, Level, LogEntry, PageState, PlanItem, Settings, Slot } from './types';

/** Intervalles de révision en jours : J+1, J+3, J+7, J+14, J+30, puis entretien. */
export const INTERVALS = [1, 3, 7, 14, 30];

const LEVEL_ORDER: Level[] = ['non', 'faible', 'moyen', 'bien'];
const GRADE_ORDER: Grade[] = ['faible', 'moyen', 'bien'];

export function goalPages(goal: Pick<Goal, 'fromSurah' | 'toSurah'>): [number, number] {
  const a = Math.min(goal.fromSurah, goal.toSurah);
  const b = Math.max(goal.fromSurah, goal.toSurah);
  return [SURAHS[a - 1].startPage, SURAHS[b - 1].endPage];
}

/** Niveau d'une page = le plus faible des niveaux des sourates présentes sur la page. */
export function pageLevel(levels: Record<number, Level>, page: number): Level {
  const [s1, , s2] = PAGES[page - 1];
  let best = 3;
  for (let s = s1; s <= s2; s++) best = Math.min(best, LEVEL_ORDER.indexOf(levels[s] ?? 'non'));
  return LEVEL_ORDER[best];
}

export type SetupInput = {
  settings: Settings;
  levels: Record<number, Level>;
  goals: Goal[];
  slots: Slot[];
  /** Pour chaque objectif consolider/mémoriser : dernière page déjà reprise avant le début (0 = aucune) */
  doneUntil?: Record<string, number>;
};

/** Construit l'état des 604 pages à partir du paramétrage. Le premier objectif de la liste est prioritaire. */
export function buildPages(input: SetupInput, previous?: Record<number, PageState>): Record<number, PageState> {
  const pages: Record<number, PageState> = {};
  const start = input.settings.startDate;
  for (let p = 1; p <= PAGE_COUNT; p++) {
    const level = pageLevel(input.levels, p);
    const goal = input.goals.find((g) => {
      const [a, b] = goalPages(g);
      return p >= a && p <= b;
    });
    const prev = previous?.[p];
    // On garde l'historique d'une page déjà suivie (changement d'objectifs en cours de route)
    if (goal && prev && prev.status !== 'hors' && prev.status !== 'a_etudier') {
      pages[p] = { ...prev, level };
      continue;
    }
    if (!goal) {
      pages[p] = { status: 'hors', level, step: 0 };
    } else if (goal.kind === 'entretenir') {
      pages[p] = level === 'faible' || level === 'non'
        ? { status: 'revision', level, step: 0, due: start }
        : { status: 'entretien', level, step: INTERVALS.length };
    } else {
      const doneUntil = input.doneUntil?.[goal.id] ?? 0;
      pages[p] = p <= doneUntil
        ? { status: 'revision', level, step: 0, due: start }
        : { status: 'a_etudier', level, step: 0 };
    }
  }
  return pages;
}

/** Créneau du jour (ou null si repos / indisponible / avant le début). */
export function slotForDate(state: AppState, date: string): Slot | null {
  if (diffDays(date, state.settings.startDate) < 0) return null;
  if (state.unavailable.includes(date)) return null;
  const wd = weekday(date);
  const wk = weekKey(date);
  for (const slot of state.slots) {
    if (!slot.floating || slot.days.length === 0) continue;
    const chosen = state.floatingChoice[wk]?.[slot.id] ?? slot.days[0];
    if (chosen === wd) return slot;
  }
  return state.slots.find((s) => !s.floating && s.days.includes(wd)) ?? null;
}

export function studyBudget(settings: Settings, minutes: number): number {
  return Math.max(1, Math.round((minutes / 60) * settings.studyPagesPerHour * 2) / 2);
}

export function reviewCapacity(settings: Settings, minutes: number): number {
  return Math.max(1, Math.round((minutes / 30) * settings.reviewPagesPer30));
}

/** Coût d'une nouvelle page : une page déjà bien connue compte pour une demi-page. */
function studyCost(p: PageState): number {
  return p.level === 'bien' ? 0.5 : 1;
}

function goalRank(state: AppState, page: number): number {
  const i = state.goals.findIndex((g) => {
    const [a, b] = goalPages(g);
    return page >= a && page <= b;
  });
  return i < 0 ? 999 : i;
}

export function studyQueue(state: AppState): number[] {
  const out: number[] = [];
  for (let p = 1; p <= PAGE_COUNT; p++) if (state.pages[p]?.status === 'a_etudier') out.push(p);
  return out.sort((a, b) => goalRank(state, a) - goalRank(state, b) || a - b);
}

export function dueReviews(state: AppState, date: string): number[] {
  const out: number[] = [];
  for (let p = 1; p <= PAGE_COUNT; p++) {
    const s = state.pages[p];
    if (s?.status === 'revision' && s.due && diffDays(s.due, date) <= 0) out.push(p);
  }
  const weak = (p: number) => GRADE_ORDER.indexOf(state.pages[p].grade ?? 'moyen');
  return out.sort((a, b) => diffDays(state.pages[a].due!, state.pages[b].due!) || weak(a) - weak(b) || a - b);
}

export function maintenanceQueue(state: AppState): number[] {
  const all: number[] = [];
  for (let p = 1; p <= PAGE_COUNT; p++) if (state.pages[p]?.status === 'entretien') all.push(p);
  const c = state.maintenanceCursor || 1;
  return [...all.filter((p) => p >= c), ...all.filter((p) => p < c)];
}

/** Dernière page étudiée encore notée faible : elle est reprise avant toute nouvelle page. */
function pageToRestudy(state: AppState, date: string): number | null {
  for (let i = state.logs.length - 1; i >= 0; i--) {
    const log = state.logs[i];
    if (diffDays(log.date, date) >= 0) continue;
    const study = log.items.filter((it) => it.role === 'etude' && it.done !== 'non');
    if (study.length === 0) continue;
    const last = study[study.length - 1];
    const s = state.pages[last.page];
    return s?.status === 'revision' && s.grade === 'faible' ? last.page : null;
  }
  return null;
}

export type DayPlan = {
  date: string;
  slot: Slot | null;
  items: PlanItem[];
  /** Pages de révision en attente au-delà de la capacité de la séance */
  backlog: number;
  /** Vrai si le retard justifie de transformer la prochaine séance d'étude en révision */
  suggestConvert: boolean;
};

/** Pages d'étude pour une séance de `minutes` minutes. */
function studyItems(state: AppState, date: string, minutes: number): PlanItem[] {
  const items: PlanItem[] = [];
  let budget = studyBudget(state.settings, minutes);
  const re = pageToRestudy(state, date);
  if (re) {
    items.push({ page: re, role: 'etude' });
    budget -= 1;
  }
  for (const p of studyQueue(state)) {
    if (budget <= 0) break;
    items.push({ page: p, role: 'etude' });
    budget -= studyCost(state.pages[p]);
  }
  return items;
}

export function planForDate(state: AppState, date: string): DayPlan {
  const slot = slotForDate(state, date);
  const empty: DayPlan = { date, slot, items: [], backlog: 0, suggestConvert: false };
  if (!slot) return empty;
  const st = state.settings;
  const studyMin = slot.kind === 'etude' ? slot.minutes : slot.kind === 'mixte' ? slot.minutes / 2 : 0;
  const reviewMin = slot.minutes - studyMin;
  const items: PlanItem[] = studyMin > 0 ? studyItems(state, date, studyMin) : [];

  const due = dueReviews(state, date);
  const typicalReview = reviewCapacity(st, 30);

  let backlog = 0;
  if (reviewMin > 0) {
    const cap = reviewCapacity(st, reviewMin);
    const recent = due.filter((p) => !items.some((it) => it.page === p)).slice(0, cap);
    recent.forEach((p) => items.push({ page: p, role: 'recent' }));
    backlog = Math.max(0, due.length - recent.length);
    const left = cap - recent.length;
    if (left > 0) maintenanceQueue(state).slice(0, left).forEach((p) => items.push({ page: p, role: 'entretien' }));
  } else {
    backlog = due.length;
  }

  return { date, slot, items, backlog, suggestConvert: slot.kind !== 'revision' && due.length > typicalReview * 3 };
}

export type ExtraKind = 'etude' | 'revision';

export type ExtraPlan = {
  kind: ExtraKind;
  /** Type conseillé par l'app pour ce temps disponible */
  suggested: ExtraKind;
  /** Pourquoi ce conseil, en une phrase */
  reason: string;
  items: PlanItem[];
};

/** Nombre de jours d'avance pris sur les révisions quand rien n'est en retard. */
const AHEAD_DAYS = 3;

/**
 * Séance ponctuelle : l'utilisateur a `minutes` minutes en plus, l'app propose quoi faire pour avancer.
 * Révisions en retard d'abord ; sinon nouvelles pages si le temps le permet ; sinon révisions des jours suivants et entretien.
 */
export function planExtra(state: AppState, date: string, minutes: number, kind?: ExtraKind): ExtraPlan {
  const due = dueReviews(state, date);
  const queue = studyQueue(state);
  let suggested: ExtraKind;
  let reason: string;
  if (due.length > 0) {
    suggested = 'revision';
    reason = `${due.length} page${due.length > 1 ? 's' : ''} de révision ${due.length > 1 ? 'sont dues' : 'est due'} : les rattraper d'abord allège tes prochaines séances.`;
  } else if (queue.length > 0 && minutes >= 45) {
    suggested = 'etude';
    reason = 'Rien en retard : tu avances sur les nouvelles pages de ton objectif.';
  } else if (queue.length > 0) {
    suggested = 'revision';
    reason = "Rien en retard et peu de temps : tu prends de l'avance sur les révisions des prochains jours.";
  } else {
    suggested = 'revision';
    reason = 'Plus de nouvelle page à étudier : tu entretiens ce qui est acquis.';
  }
  const k = kind ?? suggested;
  if (k === 'etude') {
    const items = queue.length ? studyItems(state, date, minutes) : [];
    return { kind: k, suggested, reason, items };
  }
  const cap = reviewCapacity(state.settings, minutes);
  const soon: number[] = [];
  for (let p = 1; p <= PAGE_COUNT; p++) {
    const s = state.pages[p];
    if (s?.status === 'revision' && s.due && diffDays(s.due, date) > 0 && diffDays(s.due, date) <= AHEAD_DAYS) soon.push(p);
  }
  soon.sort((a, b) => diffDays(state.pages[a].due!, state.pages[b].due!) || a - b);
  const items: PlanItem[] = [...due, ...soon].slice(0, cap).map((page) => ({ page, role: 'recent' as const }));
  const left = cap - items.length;
  if (left > 0) maintenanceQueue(state).slice(0, left).forEach((page) => items.push({ page, role: 'entretien' }));
  return { kind: k, suggested, reason, items };
}

/** Rôle d'une page ajoutée à la main dans une séance ponctuelle (null si elle est hors objectifs). */
export function roleForPage(state: AppState, page: number): PlanItem['role'] | null {
  const s = state.pages[page];
  if (!s) return null;
  if (s.status === 'a_etudier') return 'etude';
  if (s.status === 'revision') return 'recent';
  if (s.status === 'entretien') return 'entretien';
  return null;
}

export function isExtra(log: LogEntry): boolean {
  return log.slotId.startsWith('extra');
}

function minGrade(a: Grade, b: Grade): Grade {
  return GRADE_ORDER[Math.min(GRADE_ORDER.indexOf(a), GRADE_ORDER.indexOf(b))];
}

/** Applique un bilan et renvoie le nouvel état (l'état d'origine n'est pas modifié). */
export function applyBilan(state: AppState, log: LogEntry): AppState {
  const pages = { ...state.pages };
  let cursor = state.maintenanceCursor || 1;
  const date = log.date;
  for (const it of log.items) {
    if (it.done === 'non') continue;
    const cur = pages[it.page];
    if (!cur) continue;
    const grade: Grade = it.done === 'partiel' ? minGrade(it.grade ?? 'moyen', 'moyen') : it.grade ?? 'moyen';
    if (it.role === 'etude') {
      pages[it.page] = it.done === 'fait'
        ? { ...cur, status: 'revision', step: 0, due: addDays(date, INTERVALS[0]), grade, lastSeen: date }
        : { ...cur, grade, lastSeen: date }; // partiel : la page reste à étudier
    } else if (it.role === 'recent') {
      let step = cur.step;
      if (grade === 'bien') step += 1;
      else if (grade === 'faible') step = 0;
      pages[it.page] = step >= INTERVALS.length
        ? { ...cur, status: 'entretien', step, due: undefined, grade, lastSeen: date }
        : { ...cur, status: 'revision', step, due: addDays(date, INTERVALS[step]), grade, lastSeen: date };
    } else {
      pages[it.page] = grade === 'faible'
        ? { ...cur, status: 'revision', step: 0, due: addDays(date, INTERVALS[0]), grade, lastSeen: date }
        : { ...cur, grade, lastSeen: date };
      cursor = it.page + 1 > PAGE_COUNT ? 1 : it.page + 1;
    }
  }
  const logs = [...state.logs.filter((l) => !(l.date === date && (l.slotId === log.slotId || (!isExtra(l) && !isExtra(log))))), log].sort((a, b) => diffDays(a.date, b.date));
  return { ...state, pages, logs, maintenanceCursor: cursor, updatedAt: new Date().toISOString() };
}

/** Vrai si la séance prévue ce jour-là a son bilan (les séances ponctuelles ne comptent pas). */
export function hasLog(state: AppState, date: string): boolean {
  return state.logs.some((l) => l.date === date && !isExtra(l));
}

/** Simule les jours à venir en supposant chaque séance faite comme prévu. */
export function simulate(state: AppState, from: string, days: number, grade: Grade = 'bien'): { plans: DayPlan[]; final: AppState } {
  let s = state;
  const plans: DayPlan[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const plan = planForDate(s, date);
    plans.push(plan);
    if (plan.items.length && !hasLog(s, date)) {
      const items: ItemResult[] = plan.items.map((it) => ({ ...it, done: 'fait', grade }));
      s = applyBilan(s, { date, slotId: plan.slot!.id, items });
    }
  }
  return { plans, final: s };
}

export type GoalForecast = {
  goal: Goal;
  total: number;
  studied: number;
  /** Date de fin estimée au rythme prévu (null si au-delà de 2 ans ou sans séance d'étude) */
  plannedEnd: string | null;
  /** Date de fin au rythme réel des 4 dernières semaines (null si pas assez de données) */
  actualEnd: string | null;
  /** Pages étudiées par semaine sur les 4 dernières semaines */
  actualRate: number | null;
  onTrack: boolean | null;
};

export function forecast(state: AppState, today: string): GoalForecast[] {
  const from = diffDays(today, state.settings.startDate) < 0 ? state.settings.startDate : today;
  const studyGoals = state.goals.filter((g) => g.kind !== 'entretenir');
  const remainingOf = (s: AppState, g: Goal) => {
    const [a, b] = goalPages(g);
    let n = 0;
    for (let p = a; p <= b; p++) if (s.pages[p]?.status === 'a_etudier') n++;
    return n;
  };
  // Simulation par blocs de 4 semaines jusqu'à 2 ans
  const ends: Record<string, string | null> = {};
  let s = state;
  let cursor = from;
  for (let block = 0; block < 26 && studyGoals.some((g) => !(g.id in ends)); block++) {
    const { plans, final } = simulate(s, cursor, 28);
    for (const g of studyGoals) {
      if (g.id in ends) continue;
      if (remainingOf(state, g) === 0) { ends[g.id] = today; continue; }
      if (remainingOf(final, g) === 0) {
        // Premier jour où la dernière page de l'objectif est étudiée
        const [a, b] = goalPages(g);
        const day = plans.filter((pl) => pl.items.some((it) => it.role === 'etude' && it.page >= a && it.page <= b)).pop();
        ends[g.id] = day?.date ?? addDays(cursor, 27);
      }
    }
    s = final;
    cursor = addDays(cursor, 28);
  }

  const fourWeeksAgo = addDays(today, -28);
  const studiedRecently = state.logs
    .filter((l) => diffDays(l.date, fourWeeksAgo) > 0 && diffDays(l.date, today) <= 0)
    .reduce((n, l) => n + l.items.filter((it) => it.role === 'etude' && it.done === 'fait').length, 0);
  const daysTracked = Math.min(28, Math.max(0, diffDays(today, state.settings.startDate) + 1));
  const actualRate = daysTracked >= 14 ? (studiedRecently / daysTracked) * 7 : null;

  return state.goals.map((goal) => {
    const [a, b] = goalPages(goal);
    const total = b - a + 1;
    let studied = 0;
    for (let p = a; p <= b; p++) if (state.pages[p]?.status === 'revision' || state.pages[p]?.status === 'entretien') studied++;
    if (goal.kind === 'entretenir') {
      return { goal, total, studied, plannedEnd: null, actualEnd: null, actualRate: null, onTrack: null };
    }
    const remaining = remainingOf(state, goal);
    const plannedEnd = ends[goal.id] ?? null;
    const actualEnd = actualRate && actualRate > 0 ? addDays(today, Math.ceil((remaining / actualRate) * 7)) : null;
    const ref = actualEnd ?? plannedEnd;
    const onTrack = goal.deadline && ref ? diffDays(ref, goal.deadline) <= 0 : null;
    return { goal, total, studied, plannedEnd, actualEnd, actualRate, onTrack };
  });
}

/** Série de jours de séance consécutifs avec un bilan (on ignore les jours sans séance). */
export function streak(state: AppState, today: string): number {
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const d = addDays(today, -i);
    if (diffDays(d, state.settings.startDate) < 0) break;
    if (!slotForDate(state, d)) continue;
    const done = state.logs.some((l) => l.date === d && l.items.some((it) => it.done !== 'non'));
    if (done) n++;
    else if (i === 0) continue; // aujourd'hui pas encore fait : on ne casse pas la série
    else break;
  }
  return n;
}
