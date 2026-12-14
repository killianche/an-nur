import assert from 'node:assert/strict';
import { insidePad, isTap, loadTasbih } from '../src/lib/tasbih.ts';

const pad = { left: 0, top: 0, right: 390, bottom: 844 };
for (const [x, y] of [[27, 400], [362, 400], [180, 27], [180, 816]]) {
  assert.equal(insidePad(x, y, pad, 390, 844), false);
}
assert.equal(insidePad(28, 815, pad, 390, 844), true);
assert.equal(insidePad(80, 110, { ...pad, top: 150 }, 390, 844), false);
const start = { x: 100, y: 100, time: 300, id: 1 };
assert.equal(isTap(start, 108, 108, 530), true);
assert.equal(isTap(start, 110, 110, 530), false);
assert.equal(isTap(start, 100, 100, 951), false);

const initial = { count: 0, vibration: true };
const saved = { count: 123, vibration: false };
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
try {
  for (const [raw, expected] of [
    ['{', initial], [null, initial], ['{"count":-1,"goal":-1}', initial],
    [JSON.stringify(saved), saved],
    [JSON.stringify({ ...saved, goal: 100 }), saved],
  ]) {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => raw } });
    assert.deepEqual(loadTasbih(), expected);
  }
} finally {
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
  else delete globalThis.localStorage;
}
console.log('Тасбих — границы, длительность, смещение и восстановление счёта проверены');
