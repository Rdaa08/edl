import { describe, expect, it } from 'vitest';
import { applyBilan, buildPages, hasLog, planExtra, planForDate, roleForPage } from '../lib/planner';
import { emptyState } from '../lib/defaults';
import type { AppState, Goal, Level } from '../lib/types';

function rState(): AppState {
  const s = emptyState('2027-01-04');
  const levels: Record<number, Level> = {};
  for (let i = 1; i <= 114; i++) levels[i] = i >= 49 ? 'bien' : i >= 18 ? 'moyen' : 'faible';
  const goals: Goal[] = [
    { id: 'g1', kind: 'consolider', fromSurah: 18, toSurah: 28 },
    { id: 'g2', kind: 'entretenir', fromSurah: 49, toSurah: 114 },
  ];
  const pages = buildPages({ settings: s.settings, levels, goals, slots: s.slots });
  return { ...s, setupDone: true, levels, goals, pages };
}

const studied = (s: AppState) => applyBilan(s, { date: '2027-01-04', slotId: 'jour-long', items: [
  { page: 293, role: 'etude', done: 'fait', grade: 'moyen' },
  { page: 294, role: 'etude', done: 'fait', grade: 'bien' },
] });

describe('séance ponctuelle', () => {
  it('rien en retard et 1 h : conseille d’avancer sur les nouvelles pages', () => {
    const p = planExtra(rState(), '2027-01-05', 60);
    expect(p.suggested).toEqual({ goalId: 'g1', kind: 'etude' });
    expect(p.items).toEqual([{ page: 293, role: 'etude' }]);
  });
  it('propose un choix par objectif', () => {
    const p = planExtra(rState(), '2027-01-05', 30);
    expect(p.options.map((o) => o.label)).toEqual(['Étudier S18 à S28', 'Réviser S18 à S28', 'Entretenir S49 à S114']);
  });
  it('rien en retard et 30 min après l’étude du matin : entretien S49 à S114, pas S18', () => {
    const s = applyBilan(studied(rState()), { date: '2027-01-05', slotId: 'semaine', items: [
      { page: 293, role: 'recent', done: 'fait', grade: 'bien' },
      { page: 294, role: 'recent', done: 'fait', grade: 'bien' },
    ] });
    const p = planExtra(s, '2027-01-06', 30);
    expect(p.suggested).toEqual({ goalId: 'g2', kind: 'revision' });
    expect(p.items).toHaveLength(6);
    expect(p.items.every((it) => it.role === 'entretien' && it.page >= 515)).toBe(true);
  });
  it('on peut choisir de réviser la partie en consolidation : avance sur les prochains jours', () => {
    const s = applyBilan(studied(rState()), { date: '2027-01-05', slotId: 'semaine', items: [
      { page: 293, role: 'recent', done: 'fait', grade: 'bien' },
      { page: 294, role: 'recent', done: 'fait', grade: 'bien' },
    ] });
    const p = planExtra(s, '2027-01-06', 30, { goalId: 'g1', kind: 'revision' });
    expect(p.items).toEqual([{ page: 293, role: 'recent' }, { page: 294, role: 'recent' }]);
  });
  it('révisions dues : les rattraper d’abord, même avec beaucoup de temps', () => {
    const p = planExtra(studied(rState()), '2027-01-05', 120);
    expect(p.suggested).toEqual({ goalId: 'g1', kind: 'revision' });
    expect(p.items[0]).toEqual({ page: 293, role: 'recent' });
  });
  it('on peut choisir l’étude contre le conseil', () => {
    const p = planExtra(studied(rState()), '2027-01-05', 120, { goalId: 'g1', kind: 'etude' });
    expect(p.choice).toEqual({ goalId: 'g1', kind: 'etude' });
    expect(p.items[0]).toEqual({ page: 295, role: 'etude' });
  });
  it('ne remplace pas le bilan de la séance prévue et allège la séance du jour', () => {
    let s = studied(rState());
    s = applyBilan(s, { date: '2027-01-05', slotId: 'extra-a', extra: { minutes: 15, kind: 'revision' }, items: [
      { page: 293, role: 'recent', done: 'fait', grade: 'bien' },
    ] });
    expect(hasLog(s, '2027-01-05')).toBe(false);
    expect(planForDate(s, '2027-01-05').items.some((it) => it.page === 293)).toBe(false);
    s = applyBilan(s, { date: '2027-01-05', slotId: 'semaine', items: [{ page: 294, role: 'recent', done: 'fait', grade: 'bien' }] });
    s = applyBilan(s, { date: '2027-01-05', slotId: 'extra-b', extra: { minutes: 30, kind: 'revision' }, items: [] });
    expect(hasLog(s, '2027-01-05')).toBe(true);
    expect(s.logs.filter((l) => l.date === '2027-01-05')).toHaveLength(3);
  });
  it('page ajoutée à la main : rôle selon son état', () => {
    const s = studied(rState());
    expect(roleForPage(s, 293)).toBe('recent');
    expect(roleForPage(s, 300)).toBe('etude');
    expect(roleForPage(s, 520)).toBe('entretien');
    expect(roleForPage(s, 10)).toBeNull();
  });
});
