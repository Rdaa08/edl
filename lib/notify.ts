import { addDays, formatDuration, timeToMinutes, weekday } from './dates';
import { hasLog, isExtra, planForDate, streak } from './planner';
import { pagesShort, pagesWithSurahs } from './refs';
import type { AppState } from './types';
import type { PushPayload } from './push';

export type Due = { key: string; payload: PushPayload };

/** Fenêtre après l'heure prévue pendant laquelle on envoie encore (le planificateur passe toutes les 15 min). */
const WINDOW_MIN = 60;

/**
 * Notifications à envoyer maintenant. `date` et `minutes` = date et heure locales (calendaires) de l'utilisateur.
 * Chaque notification a une clé unique pour ne pas l'envoyer deux fois.
 */
export function dueNotifications(state: AppState, date: string, minutes: number): Due[] {
  if (!state.setupDone) return [];
  const out: Due[] = [];
  const st = state.settings;

  // On regarde l'heure prévue aujourd'hui et hier (une heure de bilan à 23 h 30 déborde après minuit).
  for (const [day, offset] of [[date, 0], [addDays(date, -1), 24 * 60]] as const) {
    const since = (t: string) => minutes + offset - timeToMinutes(t);
    const inWindow = (t: string) => since(t) >= 0 && since(t) < WINDOW_MIN;

    const plan = planForDate(state, day);
    if (plan.slot && !hasLog(state, day)) {
      if (inWindow(st.reminderTime)) {
        out.push({ key: `rappel:${day}`, payload: { title: 'EDL Together · séance du jour', body: reminderText(plan), url: '/', tag: 'rappel' } });
      }
      if (inWindow(st.bilanTime)) {
        out.push({ key: `bilan:${day}`, payload: { title: 'EDL Together · bilan', body: 'Tu as fait ta séance ? Note-la en 1 minute.', url: '/?bilan=1', tag: 'bilan' } });
      }
    } else if (plan.slot && inWindow(st.reminderTime) && doneOn(state, day)) {
      // Séance déjà validée avant l'heure du rappel : on félicite à la place.
      out.push({ key: `bravo:${day}`, payload: { title: 'EDL Together · bravo !', body: bravoText(streak(state, day)), url: '/', tag: 'rappel' } });
    }
    // Dimanche : choisir le jour des créneaux flottants de la semaine qui commence demain
    if (weekday(day) === 0 && inWindow(st.reminderTime) && state.slots.some((s) => s.floating)) {
      const nextMonday = addDays(day, 1);
      if (!state.floatingChoice[nextMonday]) {
        out.push({ key: `flottant:${day}`, payload: { title: 'EDL Together · ta semaine', body: 'Quel jour pour ta séance longue cette semaine ?', url: '/?vue=semaine', tag: 'semaine' } });
      }
    }
  }
  return out;
}

/** La séance prévue du jour est notée avec au moins une page travaillée. */
function doneOn(state: AppState, day: string): boolean {
  return state.logs.some((l) => l.date === day && !isExtra(l) && l.items.some((it) => it.done !== 'non'));
}

function bravoText(n: number): string {
  const serie = n >= 2 ? ` Ça fait ${n} séances d'affilée, continue comme ça !` : ' Continue comme ça !';
  return `Objectif du jour accompli, ta séance est faite.${serie}`;
}

function reminderText(plan: ReturnType<typeof planForDate>): string {
  const slot = plan.slot!;
  const dur = formatDuration(slot.minutes);
  const by = (r: string) => plan.items.filter((i) => i.role === r).map((i) => i.page);
  const parts: string[] = [];
  if (by('etude').length) parts.push(`étude ${pagesWithSurahs(by('etude'))}`);
  if (by('recent').length) parts.push(`révision ${pagesShort(by('recent'))}`);
  if (by('entretien').length) parts.push(`entretien ${pagesShort(by('entretien'))}`);
  return `${dur} : ${parts.join(' · ') || 'séance prévue'}`;
}
