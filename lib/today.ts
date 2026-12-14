import { localNow } from './dates';
import type { AppState } from './types';

/** Date d'étude du jour pour un membre, dans son fuseau horaire (la journée commence à 4 h). */
export function studyToday(state: AppState | null, fallbackTz = 'Europe/Brussels'): string {
  return localNow(state?.settings.timezone || fallbackTz, new Date(), state?.settings.dayStartHour ?? 4).studyDate;
}
