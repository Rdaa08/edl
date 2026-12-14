import { describe, expect, it } from 'vitest';
import { applyBilan, buildPages } from '../lib/planner';
import { emptyState } from '../lib/defaults';
import { bilanPeriod, bilanRow, detectEvents, memberSummary, missedRun } from '../lib/group';
import { addDays } from '../lib/dates';
import type { AppState, Goal, Level } from '../lib/types';

function rState(): AppState {
  const s = emptyState('2027-01-04');
  const levels: Record<number, Level> = {};
  for (let i = 1; i <= 114; i++) levels[i] = i >= 49 ? 'bien' : i >= 18 ? 'moyen' : 'faible';
  const goals: Goal[] = [
    { id: 'g1', kind: 'consolider', fromSurah: 18, toSurah: 28, deadline: '2027-05-31' },
    { id: 'g2', kind: 'entretenir', fromSurah: 49, toSurah: 114 },
  ];
  const pages = buildPages({ settings: s.settings, levels, goals, slots: s.slots });
  return { ...s, setupDone: true, levels, goals, pages };
}

/** Fait chaque séance prévue comme prévu, du début jusqu'à `until` exclu. */
function doAll(s: AppState, until: string, grade: 'bien' | 'faible' = 'bien'): AppState {
  for (let d = s.settings.startDate; d < until; d = addDays(d, 1)) {
    s = applyBilan(s, { date: d, slotId: 'x', items: [{ page: 515 + (d.charCodeAt(9) % 10), role: 'entretien', done: 'fait', grade }] });
  }
  return s;
}

describe('résumé d’un membre', () => {
  it('à jour, puis alerte après 3 séances manquées', () => {
    const s = doAll(rState(), '2027-01-08');
    expect(memberSummary(s, '2027-01-08').status).toBe('a_jour');
    expect(missedRun(s, '2027-01-11')).toEqual({ n: 3, first: '2027-01-08' });
    expect(memberSummary(s, '2027-01-11').status).toBe('alerte');
  });
  it('pas commencé sans réglage', () => {
    expect(memberSummary(null, '2027-01-08').status).toBe('pas_commence');
  });
});

describe('événements du groupe', () => {
  it('bonne lancée à 7 séances, une seule fois', () => {
    const s = doAll(rState(), '2027-01-11');
    const ev = detectEvents(s, 'u1', 'Yassine', '2027-01-10', 600).filter((e) => e.kind === 'lancee');
    expect(ev).toHaveLength(1);
    expect(ev[0].key).toBe('lancee:u1:7:2027-01-10');
    expect(detectEvents(s, 'u1', 'Yassine', '2027-01-10', 900).find((e) => e.kind === 'lancee')?.key).toBe(ev[0].key);
  });
  it('alerte après 3 séances prévues manquées', () => {
    const s = doAll(rState(), '2027-01-08');
    const ev = detectEvents(s, 'u1', 'Yassine', '2027-01-11', 600);
    expect(ev.map((e) => e.kind)).toContain('alerte');
    expect(ev.find((e) => e.kind === 'alerte')!.key).toBe('alerte:u1:2027-01-08');
  });
  it('semaine sans faute annoncée le lundi', () => {
    const s = doAll(rState(), '2027-01-11');
    expect(detectEvents(s, 'u1', 'Y', '2027-01-11', 8 * 60).some((e) => e.kind === 'semaine')).toBe(false);
    expect(detectEvents(s, 'u1', 'Y', '2027-01-11', 10 * 60).some((e) => e.kind === 'semaine')).toBe(true);
    const bad = doAll(rState(), '2027-01-11', 'faible');
    expect(detectEvents(bad, 'u1', 'Y', '2027-01-11', 10 * 60).some((e) => e.kind === 'semaine')).toBe(false);
  });
  it('sourate terminée quand sa dernière page est étudiée', () => {
    let s = rState();
    // Sourate 26 : on marque toutes ses pages comme étudiées sauf la dernière
    const pages = { ...s.pages };
    for (let p = 367; p <= 375; p++) pages[p] = { ...pages[p], status: 'revision', step: 0, due: '2027-02-01' };
    s = { ...s, pages };
    s = applyBilan(s, { date: '2027-01-09', slotId: 'samedi', items: [{ page: 376, role: 'etude', done: 'fait', grade: 'bien' }] });
    const ev = detectEvents(s, 'u1', 'Y', '2027-01-10', 600).filter((e) => e.kind === 'sourate');
    expect(ev.map((e) => e.key)).toContain('sourate:u1:26');
  });
});

describe('bilan de la semaine', () => {
  it('période de 7 jours finissant le jour du bilan', () => {
    expect(bilanPeriod('2027-01-12', 0)).toEqual({ from: '2027-01-04', to: '2027-01-10' });
    expect(bilanPeriod('2027-01-10', 0, 1)).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  });
  it('compte séances, pages et notes', () => {
    let s = rState();
    s = applyBilan(s, { date: '2027-01-04', slotId: 'jour-long', items: [
      { page: 293, role: 'etude', done: 'fait', grade: 'bien' }, { page: 294, role: 'etude', done: 'fait', grade: 'faible' },
    ] });
    s = applyBilan(s, { date: '2027-01-05', slotId: 'semaine', items: [{ page: 293, role: 'recent', done: 'fait', grade: 'moyen' }] });
    const r = bilanRow(s, '2027-01-04', '2027-01-10')!;
    expect(r.planned).toBe(7);
    expect(r.done).toBe(2);
    expect(r.studied).toBe(2);
    expect(r.revised).toBe(1);
    expect(r.grades).toEqual({ bien: 1, moyen: 1, faible: 1 });
    expect(r.missedMax).toBe(5);
  });
});
