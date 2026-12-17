import { SURAH_BY_NUMBER } from '../content/surahs';

export function adjacentAyah(
  queue: { surah: number; current: number; last: number },
  step: -1 | 1,
): number | null {
  const count = SURAH_BY_NUMBER[queue.surah]?.ayahs;
  if (!count) return null;
  const target = queue.current + step;
  return target >= 1 && target <= Math.min(queue.last, count) ? target : null;
}
