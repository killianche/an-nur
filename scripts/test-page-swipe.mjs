import assert from 'node:assert/strict';
import { bindPageSwipe } from '../src/hooks/usePageSwipe.ts';

const el = new EventTarget();
el.closest = () => null;
const steps = [];
const dispose = bindPageSwipe(el, step => steps.push(step));
function send(type, x, y, fingers = 1) {
  const t = { identifier: 3, clientX: x, clientY: y };
  const event = Object.assign(new Event(type, { cancelable: true }), {
    touches: type === 'touchend' ? [] : Array(fingers).fill(t),
    changedTouches: [t],
  });
  el.dispatchEvent(event);
  return event.defaultPrevented;
}

// A cancelled pointer stream can still have a complete touch sequence in WKWebView.
send('touchstart', 280, 300);
el.dispatchEvent(new Event('pointercancel'));
assert.equal(send('touchmove', 240, 307), true);
assert.equal(send('touchend', 70, 318), true);
assert.deepEqual(steps, [1]);

// Vertical movement wins for this contact, including a sideways drift at the end.
send('touchstart', 200, 300);
assert.equal(send('touchmove', 201, 253), false);
assert.equal(send('touchend', 50, 243), false);
send('touchstart', 75, 200);
send('touchend', 170, 201);
assert.deepEqual(steps, [1, -1]);

for (const [x, event, fingers] of [[12, 'touchmove', 1], [70, 'touchcancel', 1], [70, 'touchstart', 2]]) {
  send('touchstart', x, 120);
  send(event, 130, 120, fingers);
  send('touchend', 230, 120);
}
send('touchstart', 80, 120);
assert.equal(send('touchend', 85, 121), false);
dispose();
send('touchstart', 220, 250);
send('touchend', 60, 250);
assert.deepEqual(steps, [1, -1]);


// Slow short drag, pause, reversal, fast flick, slow long drag and cancellation.
const steps2 = [];
const detach = bindPageSwipe(el, step => steps2.push(step));
el.clientWidth = 400;
function drag(xs) {
  xs.forEach(([x,timeStamp],i) => {
    const type = i === 0 ? 'touchstart' : i === xs.length-1 ? 'touchend' : 'touchmove';
    const t = {identifier:1, clientX:x, clientY:200};
    const ev = Object.assign(new Event(type,{cancelable:true}),{
      touches:type==='touchend'?[]:[t],changedTouches:[t],
    });
    Object.defineProperty(ev,'timeStamp',{value:timeStamp});
    el.dispatchEvent(ev);
  });
}
drag([[280,0],[221,230],[215,300]]);
drag([[280,0],[200,50],[200,220]]);
drag([[280,0],[60,150],[106,190]]);
drag([[280,0],[60,50],[90,70],[90,80]]);
assert.deepEqual(steps2,[]);
drag([[280,0],[260,24],[252,32]]);
drag([[80,0],[212,500],[215,690]]);
assert.deepEqual(steps2,[1,-1]);
el.closest = () => el;
drag([[80,0],[280,95]]);
assert.deepEqual(steps2,[1,-1]);
detach();
console.log('Page swipe checks passed');
