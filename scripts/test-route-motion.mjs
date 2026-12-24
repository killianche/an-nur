import assert from 'node:assert/strict';
import { routeMotion } from '../src/lib/routeMotion.ts';

let reduced = false, returning = false, renders = 0, reveals = 0;
const screen = {
  animate() { reveals++; return { cancel() {} }; },
  setAttribute(name) { assert.equal(name, 'data-restored'); },
};
globalThis.matchMedia = () => ({ matches: reduced });
globalThis.document = {
  documentElement: { dataset: {} },
  querySelector: selector => selector === '[data-returning=true]' && !returning ? null : screen,
};
const render = () => renders++;
const motion = () => document.documentElement.dataset.motion;

// Old WebKit: both directions get feedback. The final frame of an
// interactive pop must never trigger a second fade.
routeMotion('push', render);
routeMotion('pop', render);
returning = true;
routeMotion('pop', render);
returning = false;
reduced = true;
routeMotion('tabs', render);
reduced = false;
assert.deepEqual([renders, reveals], [4, 2]);

// A browser may skip the snapshots before or after running the update.
document.startViewTransition = () => { throw new Error('unavailable'); };
routeMotion('theme', render);
document.startViewTransition = update => {
  update();
  return { ready: Promise.reject(new Error('capture skipped')), finished: Promise.resolve() };
};
routeMotion('reader', render);
await Promise.resolve();
assert.deepEqual([renders, reveals, motion()], [6, 4, undefined]);

// A late callback must not restore the screen the user already left.
let pending, skipped = 0;
document.startViewTransition = update => {
  pending = update;
  return { ready: Promise.resolve(), finished: Promise.resolve(), skipTransition() { skipped++; } };
};
routeMotion('push', render);
const old = pending;
routeMotion('pop', render);
assert.equal(motion(), 'pop');
old();
pending();
await Promise.resolve();
assert.deepEqual([skipped, renders, reveals, motion()], [1, 7, 4, undefined]);
console.log('Route motion checks passed');
