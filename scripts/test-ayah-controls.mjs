import assert from 'node:assert/strict';
import { adjacentAyah } from '../src/lib/adjacentAyah.ts';
import { ayahAudioRange } from '../src/lib/ayahAudioRange.ts';

const queue = { surah: 78, current: 8, last: 9999 };
assert.equal(adjacentAyah(queue, -1), 7);
assert.equal(adjacentAyah(queue, 1), 9);
assert.equal(adjacentAyah({ ...queue, current: 1 }, -1), null);
assert.equal(adjacentAyah({ ...queue, current: 40 }, 1), null);
assert.equal(adjacentAyah({ ...queue, last: 8 }, 1), null);

const handlers = new Map();
let legacy = false;
globalThis.window = new EventTarget();
Object.defineProperty(navigator, 'mediaSession', { value: {
  setActionHandler(action, handler) {
    if (legacy && (action === 'seekforward' || action === 'nexttrack')) throw new Error('Unsupported');
    handlers.set(action, handler);
  },
} });
const calls = [];
globalThis.webkit = { messageHandlers: { bridge: {} } };
globalThis.Capacitor = {
  PluginHeaders: [{ name: 'AyahControls', methods: [{ name: 'configure', rtype: 'promise' }] }],
  nativePromise: async (name, method, options) => calls.push([name, method, options.active]),
};
const { bindMediaSessionHandlers, setMediaSessionPlaybackState, clearMediaSessionMetadata } =
  await import('../src/lib/mediaSession.ts');
const move = step => { queue.current = adjacentAyah(queue, step) ?? queue.current; };
const actions = { onPrev: () => move(-1), onNext: () => move(1) };
const release = bindMediaSessionHandlers(actions);
handlers.clear();
setMediaSessionPlaybackState('playing');
setMediaSessionPlaybackState('paused');
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(calls, []);
for (const action of ['nexttrack', 'seekforward']) {
  handlers.get(action)({ seekOffset: 10 });
  assert.equal(queue.current, 9);
  handlers.get(action === 'nexttrack' ? 'previoustrack' : 'seekbackward')({ seekOffset: 10 });
  assert.equal(queue.current, 8);
}
release();
for (const action of ['nexttrack', 'previoustrack', 'seekforward', 'seekbackward']) {
  assert.equal(handlers.get(action), null);
}
legacy = true;
const cleanup = bindMediaSessionHandlers(actions);
setMediaSessionPlaybackState('playing');
setMediaSessionPlaybackState('paused');
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(calls, [['AyahControls', 'configure', true]]);
assert.equal(handlers.get('nexttrack'), null);
window.dispatchEvent(new Event('anNurPreviousAyah'));
assert.equal(queue.current, 7);
window.dispatchEvent(new Event('anNurNextAyah'));
assert.equal(queue.current, 8);
clearMediaSessionMetadata();
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(calls.at(-1), ['AyahControls', 'configure', false]);
cleanup();
window.dispatchEvent(new Event('anNurNextAyah'));
assert.equal(queue.current, 8);

legacy = false;
delete globalThis.webkit;
const unbind = bindMediaSessionHandlers(actions);
handlers.clear();
setMediaSessionPlaybackState('playing');
assert.equal(handlers.get('seekbackward'), null);
handlers.get('nexttrack')();
assert.equal(queue.current, 9);
handlers.get('previoustrack')();
assert.equal(queue.current, 8);
unbind();
assert.equal(handlers.get('nexttrack'), null);

const starts = [7, 8, 9].map(n => ayahAudioRange('yasser', 78, n).startSeconds);
assert.ok(starts[0] < starts[1] && starts[1] < starts[2]);
console.log('Переключение аятов, Ан-Наба 7–9, секунды:', starts);

// Аль Имран на 0:35. Оба соседних аята начинаются дальше, чем ±10 с.
Object.assign(queue, { surah: 3, current: 4, last: 200 });
globalThis.webkit = { messageHandlers: { bridge: {} } };
const close = bindMediaSessionHandlers(actions);
setMediaSessionPlaybackState('playing');
const position = () => ayahAudioRange('yasser', queue.surah, queue.current);
assert.ok(position().startSeconds < 35 && position().endSeconds > 35);
handlers.get('seekbackward')({ seekOffset: 10 });
assert.equal(position().startSeconds, 17.38);
handlers.get('nexttrack')();
assert.equal(queue.current, 4);
handlers.get('seekforward')({ seekOffset: 10 });
assert.equal(position().startSeconds, 50.73);
close();

// Запись без разметки. Шаг фиксирован независимо от seekOffset системы.
let seconds = 35;
const timed = { ...actions, onSkip: delta => { seconds += delta; } };
const endTimed = bindMediaSessionHandlers(timed);
setMediaSessionPlaybackState('playing');
setMediaSessionPlaybackState('paused');
assert.equal(handlers.get('nexttrack'), null);
handlers.get('seekforward')({ seekOffset: 30 });
assert.equal(seconds, 45);
handlers.get('seekbackward')({});
assert.equal(seconds, 35);
endTimed();
legacy = true;
const endLegacy = bindMediaSessionHandlers(timed);
setMediaSessionPlaybackState('playing');
window.dispatchEvent(new Event('anNurPreviousAyah'));
assert.equal(seconds, 25);
window.dispatchEvent(new Event('anNurNextAyah'));
assert.equal(seconds, 35);
endLegacy();
legacy = false;
const restore = bindMediaSessionHandlers(actions);
handlers.get('previoustrack')();
assert.equal(queue.current, 4);
assert.equal(seconds, 35);
restore();

// Simulate iOS suspending the media pipeline for four minutes.
const { playbackSession } = await import('../src/lib/playbackSession.ts');
const { setMediaSessionMetadata } = await import('../src/lib/mediaSession.ts');
globalThis.MediaMetadata = class { constructor(meta) { Object.assign(this,meta); } };
globalThis.Capacitor.PluginHeaders[0].methods.push({name:'holdPause',rtype:'promise'});
let clock = 0;
const timers = new Map();
window.setTimeout = (run, ms) => { const key = Symbol(); timers.set(key, {run, at:clock+ms}); return key; };
window.clearTimeout = key => timers.delete(key);
async function advance(ms = 0) {
  clock += ms;
  for (const [id, timer] of timers) if (timer.at <= clock) {
    timers.delete(id);
    timer.run();
  }
  await new Promise(resolve => setImmediate(resolve));
}
let attempts = 0, rejects = 0, loads = 0, failures = 0;
const audio = Object.assign(new EventTarget(), {
  src: 'main', paused: true, readyState: 4, currentTime: 0,
  pause() { this.paused = true; },
  load() { loads++; this.currentTime = 0; this.error = null; this.readyState = 0; },
  async play() {
    attempts++;
    if (rejects > 0) { rejects--; throw Error('decoder lost'); }
    this.readyState = 4;
    this.dispatchEvent(new Event('loadedmetadata'));
    this.paused = false;
  },
});
const session = playbackSession(audio, {
  seamless:false, continuous:true, position:0, rate:() => 1.25, retrySource:() => 'backup',
  playing:() => setMediaSessionPlaybackState('playing'),
  paused:() => setMediaSessionPlaybackState('paused'),
  ended:() => assert.fail('unexpected end'),
  failed:(_,resuming) => { assert.equal(resuming,true); failures++; },
});
const releasePause = bindMediaSessionHandlers({onPlay:session.resume,onPause:session.pause});
setMediaSessionMetadata({title:'Аль-Кахф',artist:'Мержоев',artworkUrl:'/icon.png'});
session.play();
await advance();
audio.currentTime = 314.75;
audio.onwaiting();
handlers.get('pause')();
audio.error = {code:2};
audio.currentTime = 0;
audio.onerror();
audio.onwaiting();
await advance(240000);
assert.equal(attempts,1);
assert.equal(navigator.mediaSession.playbackState,'paused');
assert.equal(navigator.mediaSession.metadata.title,'Аль-Кахф');
assert.equal(calls.at(-1)[1],'holdPause');
window.dispatchEvent(new Event('anNurResume'));
handlers.get('play')();
await advance();
assert.equal(attempts,2);
assert.equal(loads,1);
assert.equal(audio.currentTime,314.75);
assert.equal(audio.playbackRate,1.25);
assert.equal(navigator.mediaSession.playbackState,'playing');
session.pause();
session.seek(333);
rejects = 1;
session.resume();
await advance();
await advance(901);
assert.equal(audio.currentTime,333);
assert.equal(audio.src,'backup');
assert.equal(navigator.mediaSession.playbackState,'playing');
session.pause();
rejects = 2;
session.resume();
await advance();
await advance(901);
assert.equal(failures,1);
assert.equal(navigator.mediaSession.playbackState,'paused');
assert.equal(navigator.mediaSession.metadata.title,'Аль-Кахф');
session.resume();
await advance();
assert.equal(audio.currentTime,333);
audio.onerror();
session.pause();
const count = attempts;
await advance(240000);
assert.equal(attempts,count);
session.resume();
await advance();
audio.onerror();
session.close();
clearMediaSessionMetadata();
releasePause();
await advance(240000);
assert.equal(attempts,count+1);
assert.equal(timers.size,0);
assert.equal(navigator.mediaSession.metadata,null);
console.log('PASS lock screen pause, 4 min, decoder reset, duplicate Play, retry and cancellation');

// A stale promise after a timeout must not overwrite the current pause or a newer track.
let settle, pendingStarts = 0, played = 0;
const pending = Object.assign(new EventTarget(), {
  readyState:0, currentTime:0, paused:true, src:'original',
  pause() { this.paused = true; },
  load() { this.currentTime = 0; },
  play() {
    this.paused = false;
    pendingStarts++;
    if (pendingStarts === 1) return new Promise(resolve => { settle = resolve; });
    return Promise.resolve();
  },
});
const delayed = playbackSession(pending, {
  seamless:false, continuous:true, position:60, rate:() => 1, retrySource:() => 'mirror',
  playing:() => played++, paused:() => {}, ended:() => assert.fail(), failed:() => assert.fail(),
});
delayed.play();
await advance(5001);
await advance(901);
assert.equal(pending.src,'mirror');
assert.equal(pending.currentTime,60);
assert.equal(played,1);
delayed.pause();
settle();
await advance(240000);
assert.equal(played,1);
assert.equal(pending.paused,true);
delayed.close();
assert.equal(timers.size,0);
console.log('PASS stalled startup, fallback and stale Play promise');

const { readListeningPosition, saveListeningPosition } = await import('../src/lib/listeningPosition.ts');
let content = '';
globalThis.localStorage = {
  getItem: () => content, setItem: (_, s) => { content = s; }, removeItem: () => { content = ''; },
};
const bookmark = { reciter:'merzhoev', surah:18, ayah:1, last:1, whole:true, continuous:true,
  seconds:171.33, duration:1484.67 };
saveListeningPosition(bookmark);
assert.deepEqual(readListeningPosition('merzhoev'),bookmark);
assert.equal(readListeningPosition('yasser'),null);
saveListeningPosition({ ...bookmark, seconds:NaN });
assert.deepEqual(readListeningPosition('merzhoev'),bookmark);
for (const data of [{surah:10},{ayah:2},{seconds:-1},{duration:2},{last:9999},{continuous:false}]) {
  content = JSON.stringify({...bookmark,...data});
  assert.equal(readListeningPosition('merzhoev'),null);
}
content = '{';
assert.equal(readListeningPosition('yasser'),null);
const verse = { ...bookmark, reciter:'yasser', ayah:17, last:110, whole:false };
saveListeningPosition(verse);
assert.deepEqual(readListeningPosition('yasser'),verse);
saveListeningPosition(null);
assert.equal(readListeningPosition('yasser'),null);
console.log('PASS persisted surah, ayah, voice, position and invalid data');
