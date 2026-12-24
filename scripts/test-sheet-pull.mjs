import assert from 'node:assert/strict';
import { bindSheetPull } from '../src/hooks/useSheetPull.ts';

globalThis.window = new EventTarget();
globalThis.cancelAnimationFrame = () => {};
globalThis.matchMedia = () => ({matches: true});
const sheet = new EventTarget();
let target = 'button', closed = 0, pull = 0;
Object.assign(sheet, {
  clientHeight: 600, scrollTop: 0,
  closest: selector => selector.includes(target) ? sheet : null,
  style: {setProperty: (_, value) => { pull = parseFloat(value); }},
  toggleAttribute() {}, removeAttribute() {},
});
const unbind = bindSheetPull(sheet, null, () => ({enabled:true, close: () => closed++}));
function touch(type, y, time, x = 140) {
  const event = new Event('touch' + type, {cancelable:true});
  const t = {identifier: 1, clientY:y, clientX:x};
  Object.defineProperty(event, 'timeStamp', {value:time});
  Object.assign(event, {touches:type === 'end' ? [] : [t], changedTouches:[t]});
  sheet.dispatchEvent(event);
  return event.defaultPrevented;
}

// A row is clickable, yet the same contact can take the list to the
// top and carry the sheet with the remaining distance.
sheet.scrollTop = 180;
touch('start', 90, 0);
assert(touch('move', 190, 130));
assert.deepEqual([sheet.scrollTop, pull], [80, 0]);
touch('move', 390, 480);
assert.deepEqual([sheet.scrollTop, pull], [0, 120]);
assert(touch('end', 390, 520));
assert.equal(closed, 1);

// Slow short, cancelled and reversed drags all settle back.
for (const end of ['end', 'cancel']) {
  touch('start', 180, 0);
  touch('move', 215, 200);
  touch(end, 215, 230);
  assert.equal(pull, 0);
}
touch('start', 100, 0);
touch('move', 320, 240);
touch('move', 226, 300);
touch('end', 226, 310);
assert.deepEqual([pull, closed], [0, 1]);
for (const [kind, x, y] of [['button', 140, 100], ['button', 30, 214], ['input', 140, 420], ['slider', 140, 390]]) {
  target = kind;
  touch('start', 200, 0);
  assert(!touch('move', y, 150, x));
  assert(!touch('end', y, 180, x));
}
target = 'button';
touch('start', 180, 0);
assert(!touch('end', 180, 20));
assert.equal(closed, 1);
touch('start', 180, 0);
touch('move', 216, 45);
touch('end', 216, 50);
assert.equal(closed, 2);
unbind();
console.log('Sheet drag, tap, scroll handoff, reversal, flick and cancellation passed');
