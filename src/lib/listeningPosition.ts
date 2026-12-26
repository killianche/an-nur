import { SURAH_BY_NUMBER } from '../content/surahs';
import { reciterById, reciterHasSurah, type ReciterId } from './reciters';

const key = 'audio.listeningPosition.v1';

// Seconds are relative to the actual file. In offline ayah mode they differ
// from the position on the full-surah progress bar.
export type ListeningPosition = {
  reciter: ReciterId;
  surah: number;
  ayah: number;
  last: number;
  whole: boolean;
  continuous: boolean;
  seconds: number;
  duration: number;
};

function valid(p: ListeningPosition, reciter: ReciterId) {
  const count = SURAH_BY_NUMBER[p.surah]?.ayahs;
  return p.reciter === reciter && reciterHasSurah(reciter, p.surah) && !!count
    && Number.isInteger(p.ayah) && Number.isInteger(p.last)
    && p.ayah >= 1 && p.last >= p.ayah && p.last <= count
    && typeof p.whole === 'boolean' && typeof p.continuous === 'boolean'
    && (!reciterById(reciter).timelineOnly || (p.ayah === 1 && p.last === 1 && p.continuous))
    && Number.isFinite(p.seconds) && Number.isFinite(p.duration)
    && p.seconds >= 0 && p.seconds < p.duration;
}

export function readListeningPosition(reciter: ReciterId): ListeningPosition | null {
  try {
    const p = JSON.parse(localStorage.getItem(key) ?? 'null');
    return p && valid(p, reciter) ? p : null;
  } catch { return null; }
}

export function saveListeningPosition(p: ListeningPosition | null) {
  try {
    if (!p) localStorage.removeItem(key);
    else if (valid(p, p.reciter)) localStorage.setItem(key, JSON.stringify(p));
  } catch { /* Storage can be unavailable. Playback should still work. */ }
}
