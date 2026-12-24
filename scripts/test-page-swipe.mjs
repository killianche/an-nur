import assert from 'node:assert/strict';
import { bindPageSwipe, shouldTurn } from '../src/hooks/usePageSwipe.ts';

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
  xs.forEach(([x,timeStamp,y=200],i) => {
    const type = i === 0 ? 'touchstart' : i === xs.length-1 ? 'touchend' : 'touchmove';
    const t = {identifier:1, clientX:x, clientY:y};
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
// The same movement should page an azkar card but not trigger edge back.
el.closest = () => null;
el.clientWidth = 390;
const cards = [];
const unbind = bindPageSwipe(el, step => cards.push(step), undefined, 'azkar');
assert.equal(shouldTurn(-52, -.2, 390), false);
drag([[230,0],[207,90],[178,218],[178,243]]);
drag([[110,0],[118,30,209],[140,100,210],[162,209,213],[162,234,213]]);
drag([[210,0],[191,43],[188,62]]);
assert.deepEqual(cards, [1, -1, 1]);

// Tiny drift, paused drag, reversal, vertical scroll and the back edge.
drag([[170,0],[181,14],[183,20]]);
drag([[170,0],[222,110],[222,330]]);
drag([[180,0],[105,96],[130,120],[130,130]]);
drag([[90,0],[95,12,225],[145,90,230],[157,102,230]]);
drag([[15,0],[75,180],[78,200]]);
send('touchstart',215,200);
send('touchmove',160,205);
send('touchcancel',158,205);
send('touchend',158,205);
assert.deepEqual(cards, [1, -1, 1]);
el.clientWidth = 820;
drag([[600,0],[548,202],[548,237]]);
assert.deepEqual(cards, [1, -1, 1, 1]);
unbind();
console.log('Page swipe checks passed');
