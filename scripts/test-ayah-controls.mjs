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
