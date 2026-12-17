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
globalThis.window = new EventTarget();
Object.defineProperty(navigator, 'mediaSession', { value: {
  setActionHandler(action, handler) {
    if (action === 'seekforward') throw new Error('Unsupported');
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
