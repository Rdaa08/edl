// Génère lib/quran-data.ts (mushaf de Médine, 604 pages, riwaya Hafs) à partir du paquet quran-meta.
import { writeFileSync } from 'node:fs';
import * as H from 'quran-meta/hafs';
import { surahNamesFr } from 'quran-meta/i18n';

const surahs = [];
for (let s = 1; s <= 114; s++) {
  const meta = H.getSurahMeta(s);
  const [name, meaning] = surahNamesFr[s];
  surahs.push({
    n: s,
    name,
    meaning,
    ayahs: meta.ayahCount,
    startPage: H.findPage(s, 1),
    endPage: H.findPage(s, meta.ayahCount),
  });
}

const pages = [];
for (let p = 1; p <= 604; p++) {
  const m = H.getPageMeta(p);
  pages.push([m.first[0], m.first[1], m.last[0], m.last[1]]);
}

// Repères vérifiés à la main
const check = { 18: 293, 29: 396, 49: 515, 50: 518, 114: 604 };
for (const [s, p] of Object.entries(check)) {
  if (surahs[s - 1].startPage !== p) throw new Error(`Sourate ${s} devrait commencer p. ${p}`);
}

const out = `// Fichier généré par scripts/gen-quran-data.mjs : ne pas modifier à la main.
// Source : paquet npm quran-meta (mushaf de Médine, 604 pages, Hafs).

export type SurahInfo = { n: number; name: string; meaning: string; ayahs: number; startPage: number; endPage: number };

export const SURAHS: SurahInfo[] = ${JSON.stringify(surahs)};

/** PAGES[p - 1] = [sourate début, verset début, sourate fin, verset fin] */
export const PAGES: [number, number, number, number][] = ${JSON.stringify(pages)};

export const PAGE_COUNT = 604;
`;
writeFileSync(new URL('../lib/quran-data.ts', import.meta.url), out);
console.log('lib/quran-data.ts écrit :', surahs.length, 'sourates,', pages.length, 'pages');
