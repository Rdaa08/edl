import { PAGES, SURAHS } from './quran-data';
import type { ItemRole } from './types';

export function surahName(n: number): string {
  return SURAHS[n - 1]?.name ?? `Sourate ${n}`;
}

/** « Al Kahf 75–83 » ou « Al Isrâ' 105 → Al Kahf 4 » */
export function pageRef(page: number): string {
  const [s1, a1, s2, a2] = PAGES[page - 1];
  if (s1 === s2) return `${surahName(s1)} ${a1}–${a2}`;
  return `${surahName(s1)} ${a1} → ${surahName(s2)} ${a2}`;
}

export const ROLE_LABEL: Record<ItemRole, string> = {
  etude: 'Étude',
  recent: 'Révision récente',
  entretien: 'Entretien',
};

/** Regroupe des pages consécutives : [296, 297, 540] → « p. 296-297, 540 » */
export function pagesShort(pages: number[]): string {
  const s = [...pages].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    parts.push(i === j ? `${s[i]}` : `${s[i]}-${s[j]}`);
    i = j;
  }
  return parts.length ? `p. ${parts.join(', ')}` : '';
}
