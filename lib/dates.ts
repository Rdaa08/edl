// Dates au format AAAA-MM-JJ, sans fuseau : on travaille en jours calendaires.

export function parseDay(d: string): number {
  return Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 864e5;
}

export function formatDay(n: number): string {
  return new Date(n * 864e5).toISOString().slice(0, 10);
}

export function addDays(d: string, k: number): string {
  return formatDay(parseDay(d) + k);
}

export function diffDays(a: string, b: string): number {
  return parseDay(a) - parseDay(b);
}

/** 0 = dimanche … 6 = samedi */
export function weekday(d: string): number {
  return new Date(parseDay(d) * 864e5).getUTCDay();
}

/** Lundi de la semaine qui contient d (sert de clé de semaine). */
export function weekKey(d: string): string {
  const wd = weekday(d);
  return addDays(d, wd === 0 ? -6 : 1 - wd);
}

/**
 * Date et heure locales dans un fuseau donné. La journée « d'étude » commence à dayStartHour
 * (par défaut 4 h) : un bilan fait à 0 h 30 compte pour la veille.
 */
export function localNow(timeZone: string, now = new Date(), dayStartHour = 4): { date: string; studyDate: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const date = `${get('year')}-${get('month')}-${get('day')}`;
  const minutes = Number(get('hour')) * 60 + Number(get('minute'));
  const studyDate = minutes < dayStartHour * 60 ? addDays(date, -1) : date;
  return { date, studyDate, minutes };
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export const JOURS_COURTS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
export function jourNom(wd: number): string {
  return JOURS[wd];
}

export function formatLong(d: string, withYear = false): string {
  const s = `${JOURS[weekday(d)]} ${Number(d.slice(8, 10))} ${MOIS[Number(d.slice(5, 7)) - 1]}`;
  return withYear ? `${s} ${d.slice(0, 4)}` : s;
}

export function formatShort(d: string): string {
  return `${Number(d.slice(8, 10))} ${MOIS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
}

/** 30 → « 30 min », 60 → « 1 h », 90 → « 1 h 30 » */
export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

export function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
