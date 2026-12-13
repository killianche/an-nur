import { ayahAudioRange } from './ayahAudioRange';
import { SURAH_BY_NUMBER } from '../content/surahs';
import type { ReciterId } from './reciters';

export type SurahTime = { position: number; duration: number };

/** Время записи суры. У старых офлайн-файлов шкала приблизительная:
 * отдельный MP3 может быть длиннее или короче своего участка в записи. */
export function surahTime(
  reciter: ReciterId, surah: number, ayah: number, continuous: boolean,
  currentTime: number, mediaDuration: number,
): SurahTime {
  const knownDuration = Number.isFinite(mediaDuration) && mediaDuration > 0;
  const duration = continuous && knownDuration
    ? mediaDuration
    : ayahAudioRange(reciter, surah, SURAH_BY_NUMBER[surah]?.ayahs)?.endSeconds ?? 0;
  let position = Number.isFinite(currentTime) ? Math.max(0, currentTime) : 0;
  if (!continuous) {
    const range = ayahAudioRange(reciter, surah, ayah);
    if (range) {
      // Разметка иногда содержит перекрытия и паузы. Стыкуем соседние
      // файлы по началу следующего аята, чтобы шкала не прыгала назад.
      const next = ayahAudioRange(reciter, surah, ayah + 1);
      const length = (next?.startSeconds ?? range.endSeconds) - range.startSeconds;
      position = range.startSeconds + Math.min(length,
        knownDuration ? length * position / mediaDuration : position);
    }
  }
  return { position: Math.min(duration, position), duration };
}

export function formatPlaybackTime(seconds: number): string {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return (hours ? hours + ':' + pad(minutes) : minutes) + ':' + pad(whole % 60);
}
