import { PAGES, PAGE_COUNT, SURAHS } from './quran-data';
import { addDays, diffDays, formatDuration, weekKey, weekday } from './dates';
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
  const fixed = state.slots.filter((s) => !s.floating && s.days.includes(wd));
  return fixed.length > 1 ? combineSlots(fixed, wd) : fixed[0] ?? null;
}

/** Minutes d'étude d'un créneau (le reste est de la révision). */
export function slotStudyMinutes(slot: Slot): number {
  if (slot.studyMinutes !== undefined) return slot.studyMinutes;
  return slot.kind === 'etude' ? slot.minutes : slot.kind === 'mixte' ? slot.minutes / 2 : 0;
}

/** Plusieurs créneaux fixes le même jour : on les additionne en une seule séance. */
function combineSlots(slots: Slot[], wd: number): Slot {
  const minutes = slots.reduce((n, s) => n + s.minutes, 0);
  const studyMinutes = slots.reduce((n, s) => n + slotStudyMinutes(s), 0);
  const kind = studyMinutes === 0 ? 'revision' : studyMinutes === minutes ? 'etude' : 'mixte';
  return { id: slots.map((s) => s.id).join('+'), days: [wd], minutes, kind, floating: false, studyMinutes };
}

/** Libellé d'une séance : « Étude · 2 h », ou « Étude 2 h + révision 30 min » pour un créneau combiné. */
export function slotLabel(slot: Slot): string {
  const study = slotStudyMinutes(slot);
  const names = { etude: 'Étude', revision: 'Révision', mixte: 'Mixte' } as const;
  if (slot.studyMinutes !== undefined && study > 0 && study < slot.minutes) {
    return `Étude ${formatDuration(study)} + révision ${formatDuration(slot.minutes - study)}`;
  }
  return `${names[slot.kind]} · ${formatDuration(slot.minutes)}`;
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
function studyItems(state: AppState, date: string, minutes: number, range?: [number, number]): PlanItem[] {
  const items: PlanItem[] = [];
  let budget = studyBudget(state.settings, minutes);
  const inRange = (p: number) => !range || (p >= range[0] && p <= range[1]);
  const re = pageToRestudy(state, date);
  if (re && inRange(re)) {
    items.push({ page: re, role: 'etude' });
    budget -= 1;
  }
  for (const p of studyQueue(state)) {
    if (budget <= 0) break;
    if (!inRange(p)) continue;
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
  const studyMin = slotStudyMinutes(slot);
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

/** Une façon d'utiliser une séance en plus : étudier ou réviser dans un objectif donné. */
export type ExtraChoice = { goalId: string; kind: ExtraKind };

export type ExtraOption = ExtraChoice & { label: string };

export type ExtraPlan = {
  /** Choix retenu (celui de l'utilisateur, sinon le conseil) */
  choice: ExtraChoice;
  /** Choix conseillé par l'app pour ce temps disponible */
  suggested: ExtraChoice;
  /** Pourquoi ce conseil, en une phrase */
  reason: string;
  options: ExtraOption[];
  items: PlanItem[];
};

const GOAL_VERB: Record<Goal['kind'], string> = { consolider: 'Consolider', memoriser: 'Mémoriser', entretenir: 'Entretenir' };

export function goalLabel(goal: Goal): string {
  const a = Math.min(goal.fromSurah, goal.toSurah);
  const b = Math.max(goal.fromSurah, goal.toSurah);
  return a === b ? `S${a}` : `S${a} à S${b}`;
}

/** Nombre de jours d'avance pris sur les révisions quand rien n'est en retard. */
const AHEAD_DAYS = 3;
/** En dessous de cette durée, une séance en plus ne propose pas de nouvelle page par défaut. */
const MIN_STUDY_MINUTES = 45;

function inGoal(goal: Goal, page: number): boolean {
  const [a, b] = goalPages(goal);
  return page >= a && page <= b;
}

/** Jours depuis la dernière fois qu'une page d'entretien de l'objectif a été revue (la plus ancienne). */
function maintenanceAge(state: AppState, goal: Goal, date: string): number {
  const next = maintenanceQueue(state).find((p) => inGoal(goal, p));
  if (!next) return -1;
  const seen = state.pages[next].lastSeen;
  return seen ? diffDays(date, seen) : 9999;
}

function extraItems(state: AppState, date: string, minutes: number, goal: Goal, kind: ExtraKind): PlanItem[] {
  if (kind === 'etude') return studyItems(state, date, minutes, goalPages(goal));
  const cap = reviewCapacity(state.settings, minutes);
  const due = dueReviews(state, date).filter((p) => inGoal(goal, p));
  const soon: number[] = [];
  for (let p = 1; p <= PAGE_COUNT; p++) {
    const s = state.pages[p];
    if (inGoal(goal, p) && s?.status === 'revision' && s.due && diffDays(s.due, date) > 0 && diffDays(s.due, date) <= AHEAD_DAYS) soon.push(p);
  }
  soon.sort((a, b) => diffDays(state.pages[a].due!, state.pages[b].due!) || a - b);
  const maintenance = maintenanceQueue(state).filter((p) => inGoal(goal, p));
  // Pour un objectif d'entretien, le tour d'entretien passe avant l'avance sur les révisions
  const order = goal.kind === 'entretenir'
    ? [...due.map((p) => ['recent', p] as const), ...maintenance.map((p) => ['entretien', p] as const), ...soon.map((p) => ['recent', p] as const)]
    : [...due.map((p) => ['recent', p] as const), ...soon.map((p) => ['recent', p] as const), ...maintenance.map((p) => ['entretien', p] as const)];
  return order.slice(0, cap).map(([role, page]) => ({ page, role }));
}

/**
 * Séance ponctuelle : l'utilisateur a `minutes` minutes en plus et choisit (ou non) l'objectif à travailler.
 * Sans choix, l'app prend l'objectif le plus en retard : révisions dues d'abord, puis nouvelles pages
 * s'il y a assez de temps, puis l'entretien resté le plus longtemps sans être revu.
 */
export function planExtra(state: AppState, date: string, minutes: number, choice?: ExtraChoice): ExtraPlan {
  const options: ExtraOption[] = [];
  for (const g of state.goals) {
    const [a, b] = goalPages(g);
    const toStudy = g.kind !== 'entretenir' && studyQueue(state).some((p) => p >= a && p <= b);
    if (toStudy) options.push({ goalId: g.id, kind: 'etude', label: `Étudier ${goalLabel(g)}` });
    options.push({ goalId: g.id, kind: 'revision', label: `${g.kind === 'entretenir' ? GOAL_VERB.entretenir : 'Réviser'} ${goalLabel(g)}` });
  }

  const due = dueReviews(state, date);
  const byDue = state.goals
    .map((g) => ({ g, n: due.filter((p) => inGoal(g, p)).length }))
    .filter((x) => x.n > 0)
    .sort((x, y) => y.n - x.n);
  const studyOpt = options.find((o) => o.kind === 'etude');
  const maint = state.goals
    .map((g) => ({ g, age: maintenanceAge(state, g, date) }))
    .filter((x) => x.age >= 0)
    .sort((x, y) => y.age - x.age);

  let suggested: ExtraChoice;
  let reason: string;
  if (byDue.length) {
    const { g, n } = byDue[0];
    suggested = { goalId: g.id, kind: 'revision' };
    reason = `${n} page${n > 1 ? 's' : ''} de ${goalLabel(g)} ${n > 1 ? 'sont dues' : 'est due'} : les rattraper d'abord allège tes prochaines séances.`;
  } else if (studyOpt && minutes >= MIN_STUDY_MINUTES) {
    suggested = { goalId: studyOpt.goalId, kind: 'etude' };
    reason = 'Rien en retard : tu avances sur les nouvelles pages de ton objectif.';
  } else if (maint.length) {
    const { g, age } = maint[0];
    suggested = { goalId: g.id, kind: 'revision' };
    reason = age >= 9999
      ? `Rien en retard : tu fais avancer le tour d'entretien de ${goalLabel(g)}.`
      : `Rien en retard : la page d'entretien la plus ancienne de ${goalLabel(g)} n'a pas été revue depuis ${age} jour${age > 1 ? 's' : ''}.`;
  } else if (options.length) {
    suggested = { goalId: options[options.length - 1].goalId, kind: 'revision' };
    reason = "Rien en retard : tu prends de l'avance sur les révisions des prochains jours.";
  } else {
    return { choice: { goalId: '', kind: 'revision' }, suggested: { goalId: '', kind: 'revision' }, reason: 'Ajoute un objectif dans les réglages.', options, items: [] };
  }

  const chosen = choice && options.some((o) => o.goalId === choice.goalId && o.kind === choice.kind) ? choice : suggested;
  const goal = state.goals.find((g) => g.id === chosen.goalId)!;
  return { choice: chosen, suggested, reason, options, items: extraItems(state, date, minutes, goal, chosen.kind) };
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

/**
 * Séance déjà validée, puis semaine type modifiée (ex. révision ajoutée le même jour) :
 * plan de la partie qui reste, à partir des seuls créneaux pas encore couverts par le bilan.
 */
export function complementPlan(state: AppState, date: string, log: LogEntry): DayPlan | null {
  const slot = slotForDate(state, date);
  if (!slot || isExtra(log)) return null;
  const covered = log.slotId.split('+');
  const missing = slot.id.split('+').filter((id) => !covered.includes(id));
  if (missing.length === 0 || missing.length === slot.id.split('+').length) return null;
  const plan = planForDate({ ...state, slots: state.slots.filter((s) => missing.includes(s.id)) }, date);
  const items = plan.items.filter((it) => !log.items.some((l) => l.page === it.page));
  return items.length ? { ...plan, items } : null;
}

/** Ajoute le complément au bilan déjà fait du jour : un seul bilan, qui couvre toute la séance. */
export function completeBilan(state: AppState, base: LogEntry, addition: LogEntry, fullSlotId: string): AppState {
  const s = applyBilan(state, addition);
  const merged: LogEntry = {
    ...base,
    slotId: fullSlotId,
    items: [...base.items, ...addition.items],
    recited: base.recited || addition.recited,
    note: [base.note, addition.note].filter(Boolean).join(' · ') || undefined,
  };
  return { ...s, logs: s.logs.map((l) => (l === addition || (l.date === addition.date && l.slotId === addition.slotId) ? merged : l)) };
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
