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

export type Segment = { surah: number; name: string; meaning: string; from: number; to: number; whole: boolean };

/** Ce qu'il y a sur une page, sourate par sourate : « 18 · Al Kahf, versets 75 à 83 ». */
export function pageSegments(page: number): Segment[] {
  const [s1, a1, s2, a2] = PAGES[page - 1];
  const out: Segment[] = [];
  for (let s = s1; s <= s2; s++) {
    const info = SURAHS[s - 1];
    const from = s === s1 ? a1 : 1;
    const to = s === s2 ? a2 : info.ayahs;
    out.push({ surah: s, name: info.name, meaning: info.meaning, from, to, whole: from === 1 && to === info.ayahs });
  }
  return out;
}

export function segmentText(sg: Segment): string {
  if (sg.from === sg.to) return `verset ${sg.from}`;
  return `versets ${sg.from} à ${sg.to}`;
}

/** « p. 293-294 · Al Kahf » : pages + sourates concernées */
export function pagesWithSurahs(pages: number[]): string {
  if (!pages.length) return '';
  const names: string[] = [];
  for (const p of pages) for (const sg of pageSegments(p)) if (!names.includes(sg.name)) names.push(sg.name);
  return `${pagesShort(pages)} · ${names.join(', ')}`;
}
