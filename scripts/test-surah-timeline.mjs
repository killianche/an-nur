import assert from 'node:assert/strict';
import { SURAHS } from '../src/content/surahs.ts';
import { RECITERS } from '../src/lib/reciters.ts';
import { ayahAudioRange } from '../src/lib/ayahAudioRange.ts';
import { formatPlaybackTime, surahTime } from '../src/lib/surahTimeline.ts';

assert.equal(formatPlaybackTime(300), '5:00');
assert.equal(formatPlaybackTime(3785.2), '1:03:05');
let count = 0;
for (const { id, timelineOnly } of RECITERS) {
  if (timelineOnly) {
    assert.equal(ayahAudioRange(id, 1, 1), null);
    assert.deepEqual(surahTime(id, 1, 1, true, 31, 63), {position:31, duration:63});
    continue;
  }
  for (const { number, ayahs } of SURAHS) {
    const end = ayahAudioRange(id, number, ayahs).endSeconds;
    const duration = end + 0.5;
    let prev = 0;
    for (let ayah = 1; ayah <= ayahs; ayah++) {
      const start = ayahAudioRange(id, number, ayah).startSeconds;
      assert.deepEqual(surahTime(id, number, ayah, true, start, duration),
        { position: start, duration });
      assert.equal(surahTime(id, number, ayah, true, start, NaN).duration, end);
      for (const elapsed of [0, 2, 4]) {
        const t = surahTime(id, number, ayah, false, elapsed, 4);
        assert.equal(t.duration, end);
        assert.ok(t.position >= prev - 1e-8 && t.position <= end);
        prev = t.position;
      }
      count++;
    }
    assert.ok(Math.abs(prev - end) < 1e-8);
  }
}
console.log('Проверена шкала суры для ' + count + ' сочетаний чтеца и аята');
