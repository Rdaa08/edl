import type { AppState, Goal, Level, Settings, Slot } from './types';

export function defaultSettings(today: string): Settings {
  let tz = 'Europe/Brussels';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch {}
  return { timezone: tz, reminderTime: '20:00', bilanTime: '23:30', startDate: today, studyPagesPerHour: 1, reviewPagesPer30: 6, dayStartHour: 4 };
}

/** Semaine type proposée par défaut (modifiable) : 30 min de révision en semaine, 2 h d'étude le samedi et un jour flottant, 1 h de révision le dimanche. */
export function defaultSlots(): Slot[] {
  return [
    { id: 'semaine', days: [1, 2, 3, 4, 5], minutes: 30, kind: 'revision', floating: false },
    { id: 'jour-long', days: [1, 3, 5], minutes: 120, kind: 'etude', floating: true },
    { id: 'samedi', days: [6], minutes: 120, kind: 'etude', floating: false },
    { id: 'dimanche', days: [0], minutes: 60, kind: 'revision', floating: false },
  ];
}

export function emptyState(today: string): AppState {
  const levels: Record<number, Level> = {};
  for (let s = 1; s <= 114; s++) levels[s] = 'non';
  const goals: Goal[] = [];
  return {
    schema: 1, setupDone: false, settings: defaultSettings(today), levels, goals, slots: defaultSlots(),
    pages: {}, floatingChoice: {}, unavailable: [], logs: [], maintenanceCursor: 1, updatedAt: new Date(0).toISOString(),
  };
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}
