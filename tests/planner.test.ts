import { describe, expect, it } from 'vitest';
import { applyBilan, buildPages, forecast, goalPages, planForDate, slotForDate, simulate } from '../lib/planner';
import { emptyState } from '../lib/defaults';
import type { AppState, Goal, Level } from '../lib/types';

// Le programme de R : consolider 18-28, entretenir 49-114, début le lundi 4 janvier 2027.
function rState(): AppState {
  const s = emptyState('2027-01-04');
  const levels: Record<number, Level> = {};
  for (let i = 1; i <= 114; i++) levels[i] = i >= 49 ? 'bien' : i >= 18 ? 'moyen' : 'faible';
  const goals: Goal[] = [
    { id: 'g1', kind: 'consolider', fromSurah: 18, toSurah: 28, deadline: '2027-05-31' },
    { id: 'g2', kind: 'entretenir', fromSurah: 49, toSurah: 114 },
  ];
  s.settings.timezone = 'Europe/Brussels';
  const pages = buildPages({ settings: s.settings, levels, goals, slots: s.slots });
  return { ...s, setupDone: true, levels, goals, pages };
}

describe('données du mushaf', () => {
  it('place les objectifs de R sur les bonnes pages', () => {
    expect(goalPages({ fromSurah: 18, toSurah: 28 })).toEqual([293, 396]);
    expect(goalPages({ fromSurah: 49, toSurah: 114 })).toEqual([515, 604]);
  });
});

describe('créneaux', () => {
  it('lundi : jour long par défaut (premier jour possible), mardi : révision 30 min', () => {
    const s = rState();
    expect(slotForDate(s, '2027-01-04')?.id).toBe('jour-long');
    expect(slotForDate(s, '2027-01-05')?.minutes).toBe(30);
    expect(slotForDate(s, '2027-01-09')?.id).toBe('samedi');
    expect(slotForDate(s, '2027-01-10')?.minutes).toBe(60);
  });
  it('respecte le jour long choisi pour la semaine', () => {
    const s = { ...rState(), floatingChoice: { '2027-01-04': { 'jour-long': 3 } } };
    expect(slotForDate(s, '2027-01-04')?.id).toBe('semaine');
    expect(slotForDate(s, '2027-01-06')?.id).toBe('jour-long');
  });
  it('rien avant la date de début', () => {
    expect(slotForDate(rState(), '2027-01-03')).toBeNull();
  });
});

describe('plan du jour', () => {
  it('séance de 2 h : 2 nouvelles pages à partir de 293', () => {
    const plan = planForDate(rState(), '2027-01-04');
    expect(plan.items).toEqual([{ page: 293, role: 'etude' }, { page: 294, role: 'etude' }]);
  });
  it('séance de 30 min : 6 pages, révisions dues puis entretien', () => {
    let s = rState();
    s = applyBilan(s, { date: '2027-01-04', slotId: 'jour-long', items: [
      { page: 293, role: 'etude', done: 'fait', grade: 'moyen' },
      { page: 294, role: 'etude', done: 'fait', grade: 'bien' },
    ] });
    const plan = planForDate(s, '2027-01-05');
    expect(plan.items.length).toBe(6);
    expect(plan.items.slice(0, 2)).toEqual([{ page: 293, role: 'recent' }, { page: 294, role: 'recent' }]);
    expect(plan.items[2]).toEqual({ page: 515, role: 'entretien' });
  });
});

describe('adaptation', () => {
  it('une page faible revient à J+1, une page bien avance', () => {
    let s = rState();
    s = applyBilan(s, { date: '2027-01-04', slotId: 'x', items: [{ page: 293, role: 'etude', done: 'fait', grade: 'bien' }] });
    s = applyBilan(s, { date: '2027-01-05', slotId: 'x', items: [{ page: 293, role: 'recent', done: 'fait', grade: 'bien' }] });
    expect(s.pages[293].due).toBe('2027-01-08');
    s = applyBilan(s, { date: '2027-01-08', slotId: 'x', items: [{ page: 293, role: 'recent', done: 'fait', grade: 'faible' }] });
    expect(s.pages[293].due).toBe('2027-01-09');
  });
  it('une page étudiée faible est reprise avant toute nouvelle page', () => {
    let s = rState();
    s = applyBilan(s, { date: '2027-01-04', slotId: 'x', items: [
      { page: 293, role: 'etude', done: 'fait', grade: 'bien' },
      { page: 294, role: 'etude', done: 'fait', grade: 'faible' },
    ] });
    const plan = planForDate(s, '2027-01-09');
    expect(plan.items[0]).toEqual({ page: 294, role: 'etude' });
    expect(plan.items[1]).toEqual({ page: 295, role: 'etude' });
  });
  it('une séance ratée ne double pas le travail : la séance garde sa taille', () => {
    let s = rState();
    s = applyBilan(s, { date: '2027-01-04', slotId: 'x', items: [
      { page: 293, role: 'etude', done: 'fait', grade: 'moyen' },
      { page: 294, role: 'etude', done: 'fait', grade: 'moyen' },
    ] });
    // 5 et 6 janvier ratés
    const plan = planForDate(s, '2027-01-07');
    expect(plan.items.length).toBe(6);
  });
  it('une page partielle reste à étudier', () => {
    let s = rState();
    s = applyBilan(s, { date: '2027-01-04', slotId: 'x', items: [{ page: 293, role: 'etude', done: 'partiel', grade: 'moyen' }] });
    expect(s.pages[293].status).toBe('a_etudier');
    expect(planForDate(s, '2027-01-09').items[0].page).toBe(293);
  });
});

describe('prévision', () => {
  it('à 4 pages par semaine, 104 pages finissent vers fin juin', () => {
    const [g1] = forecast(rState(), '2027-01-04');
    expect(g1.total).toBe(104);
    expect(g1.plannedEnd! >= '2027-06-01' && g1.plannedEnd! <= '2027-07-15').toBe(true);
    expect(g1.onTrack).toBe(false);
  });
  it('la simulation ne crée pas de retard qui explose', () => {
    const { plans } = simulate(rState(), '2027-01-04', 120);
    expect(Math.max(...plans.map((p) => p.backlog))).toBeLessThan(30);
  });
});

import { dueNotifications } from '../lib/notify';
describe('notifications', () => {
  it('rappel à 20 h et bilan à 23 h 30, y compris après minuit', () => {
    const s = rState(); // rappel 20:00, bilan 23:30
    expect(dueNotifications(s, '2027-01-05', 20 * 60 + 10).map((d) => d.key)).toEqual(['rappel:2027-01-05']);
    expect(dueNotifications(s, '2027-01-05', 23 * 60 + 40).map((d) => d.key)).toEqual(['bilan:2027-01-05']);
    expect(dueNotifications(s, '2027-01-06', 10).map((d) => d.key)).toEqual(['bilan:2027-01-05']);
    expect(dueNotifications(s, '2027-01-05', 19 * 60)).toEqual([]);
    const txt = dueNotifications(s, '2027-01-04', 20 * 60)[0].payload.body;
    expect(txt).toBe("2 h : étude p. 293-294 · Al Isrâ', Al Kahf");
  });
  it('pas de rappel si le bilan est fait', () => {
    let s = rState();
    s = { ...s, logs: [{ date: '2027-01-05', slotId: 'semaine', items: [] }] };
    expect(dueNotifications(s, '2027-01-05', 20 * 60 + 5)).toEqual([]);
  });
});

describe('pages reprises en cours de route', () => {
  it('marque les pages déjà reprises sans perdre l’historique', () => {
    let s = rState();
    s = applyBilan(s, { date: '2027-01-04', slotId: 'x', items: [{ page: 293, role: 'etude', done: 'fait', grade: 'bien' }] });
    const pages = buildPages({ settings: s.settings, levels: s.levels, goals: s.goals, slots: s.slots, doneUntil: { g1: 300 } }, s.pages);
    expect(pages[293]).toEqual(s.pages[293]);
    expect(pages[300].status).toBe('revision');
    expect(pages[301].status).toBe('a_etudier');
  });
  it('félicite à l\'heure du rappel si la séance est déjà faite', () => {
    let s = rState();
    s = { ...s, logs: [{ date: '2027-01-05', slotId: 'semaine', items: [{ page: 293, done: 'fait', role: 'etude' }] }] };
    const due = dueNotifications(s, '2027-01-05', 20 * 60 + 5);
    expect(due.map((d) => d.key)).toEqual(['bravo:2027-01-05']);
    expect(due[0].payload.body).toContain('Objectif du jour accompli');
    expect(dueNotifications(s, '2027-01-05', 23 * 60 + 40)).toEqual([]);
  });
});

import { planForDate as planDay, slotLabel } from '../lib/planner';
describe('plusieurs créneaux le même jour', () => {
  it('additionne étude 2 h et révision 30 min le samedi', () => {
    const s0 = rState();
    const s = { ...s0, slots: s0.slots.map((sl) => (sl.id === 'semaine' ? { ...sl, days: [1, 2, 3, 4, 5, 6] } : sl)) };
    const sat = '2027-01-09';
    const slot = slotForDate(s, sat)!;
    expect(slot.minutes).toBe(150);
    expect(slot.studyMinutes).toBe(120);
    expect(slotLabel(slot)).toBe('Étude 2 h + révision 30 min');
    const plan = planDay(s, sat);
    expect(plan.items.some((i) => i.role === 'etude')).toBe(true);
    expect(plan.items.some((i) => i.role !== 'etude')).toBe(true);
    // Un seul créneau : inchangé
    expect(slotLabel(slotForDate(s, '2027-01-05')!)).toBe('Révision · 30 min');
  });
});

import { completeBilan, complementPlan } from '../lib/planner';
describe('semaine type modifiée après validation', () => {
  it('propose la révision ajoutée et la fusionne au bilan du jour', () => {
    const s0 = rState();
    const sat = '2027-01-09';
    const studyPlan = planDay(s0, sat);
    const base = { date: sat, slotId: studyPlan.slot!.id, items: studyPlan.items.map((i) => ({ ...i, done: 'fait' as const, grade: 'bien' as const })) };
    let s = applyBilan(s0, base);
    expect(complementPlan(s, sat, s.logs.find((l) => l.date === sat)!)).toBeNull();
    // Ajout de la révision 30 min le samedi
    s = { ...s, slots: s.slots.map((sl) => (sl.id === 'semaine' ? { ...sl, days: [1, 2, 3, 4, 5, 6] } : sl)) };
    const log = s.logs.find((l) => l.date === sat)!;
    const rest = complementPlan(s, sat, log)!;
    expect(rest.slot!.id).toBe('semaine');
    expect(rest.items.length).toBeGreaterThan(0);
    expect(rest.items.every((i) => i.role !== 'etude')).toBe(true);
    const add = { date: sat, slotId: 'semaine', items: rest.items.map((i) => ({ ...i, done: 'fait' as const, grade: 'bien' as const })) };
    const s2 = completeBilan(s, log, add, 'samedi+semaine');
    const day = s2.logs.filter((l) => l.date === sat);
    expect(day).toHaveLength(1);
    expect(day[0].slotId).toBe('samedi+semaine');
    expect(day[0].items).toHaveLength(base.items.length + add.items.length);
    expect(complementPlan(s2, sat, day[0])).toBeNull();
  });
});
