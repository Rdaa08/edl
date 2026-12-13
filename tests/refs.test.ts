import { describe, expect, it } from 'vitest';
import { pageSegments, segmentText } from '../lib/refs';

describe('références', () => {
  it('page 293 : fin d’Al Isrâ’ puis début d’Al Kahf', () => {
    const s = pageSegments(293);
    expect(s.map((x) => [x.surah, x.from, x.to])).toEqual([[17, 105, 111], [18, 1, 4]]);
    expect(segmentText(s[1])).toBe('versets 1 à 4');
  });
  it('page 604 : trois sourates entières', () => {
    expect(pageSegments(604).map((x) => x.surah)).toEqual([112, 113, 114]);
    expect(pageSegments(604).every((x) => x.whole)).toBe(true);
  });
});
