import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createFly } from '../../tools/app/fly.ts';
import type { Eye } from '../../src/render/snapshot.ts';

type Heard = (e: {
  code?: string;
  movementX?: number;
  movementY?: number;
  pointerId?: number;
}) => void;

function hearing() {
  const on = new Map<string, Heard>();
  return {
    on,
    target: {
      addEventListener: (name: string, f: Heard) => void on.set(name, f),
      setPointerCapture: () => {},
    },
  };
}

test('the fly camera turns while dragged, moves on held keys, runs on shift and stops when the window loses focus', () => {
  const page = hearing(),
    element = hearing(),
    was = Object.getOwnPropertyDescriptor(globalThis, 'addEventListener');
  Object.defineProperty(globalThis, 'addEventListener', {
    value: page.target.addEventListener,
    configurable: true,
    writable: true,
  });
  const fly = createFly(element.target as unknown as HTMLElement, {
    lat: 0.3,
    lon: -1.2,
    height: 1,
    bearing: 0.4,
    pitch: -0.1,
  });
  if (was) Object.defineProperty(globalThis, 'addEventListener', was);
  else Reflect.deleteProperty(globalThis, 'addEventListener');
  const key = (name: string, code: string) => page.on.get(name)!({ code }),
    pointer = (name: string, e: Parameters<Heard>[0] = {}) =>
      element.on.get(name)!(e);
  const eyes: Eye[] = [fly(0.5)];
  key('keydown', 'KeyW');
  eyes.push(fly(1));
  key('keydown', 'ShiftLeft');
  eyes.push(fly(0.5));
  key('keyup', 'ShiftLeft');
  key('keyup', 'KeyW');
  pointer('pointerdown', { pointerId: 1 });
  pointer('pointermove', { movementX: 50, movementY: 20 });
  pointer('pointerup');
  pointer('pointermove', { movementX: 400, movementY: 400 });
  key('keydown', 'KeyE');
  key('keydown', 'ArrowRight');
  eyes.push(fly(1));
  page.on.get('blur')!({});
  eyes.push(fly(1));
  key('keydown', 'KeyQ');
  eyes.push(fly(10));
  assert.equal(eyes[0].kind, 'air');
  assert.deepEqual(eyes[4], eyes[3]);
  for (let i = 1; i < 4; i++) assert.notDeepEqual(eyes[i], eyes[i - 1]);
  assert.notDeepEqual(eyes[5], eyes[4]);
  assert.equal(
    createHash('sha256').update(JSON.stringify(eyes)).digest('hex').slice(0, 8),
    '2752b61d'
  );
});
