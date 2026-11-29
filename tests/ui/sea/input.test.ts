import { page } from '../base/installed.ts';
import { test } from 'node:test';
import { FakeEvent, FakeKeyboardEvent, pointer } from '../base/dom.ts';
import { pinsFor } from '../base/drive.ts';
import { traced } from '../../../src/ui/base/trace.ts';
import { uiLayer, viewport } from '../../../src/ui/base/page.ts';
import { createInput, type Hands } from '../../../src/ui/sea/input.ts';

const pin = pinsFor(import.meta.url);

const key = (type: 'keydown' | 'keyup', code: string) =>
  dispatchEvent(new FakeKeyboardEvent(type, { code }) as unknown as Event);

test('the sea input reads a thumb, looks, keys, fire, aim, heal and gust, and drops them on blur', () => {
  const el = page.document.createElement('div');
  page.document.body.append(el);
  let steering = true;
  const hands: Hands = { leftHanded: false, sensitivity: 1 };
  const input = createInput(
    el as unknown as HTMLElement,
    () => steering,
    () => hands
  );
  uiLayer();
  const { w, h } = viewport();
  let from = traced().length;
  const log: string[] = [];
  const read = (label: string) => {
    const said = traced()
      .slice(from)
      .filter((l) => l.includes('[sea]'))
      .map((l) => l.slice(l.indexOf(']') + 2).replace(/ \{.*$/, ''));
    from = traced().length;
    log.push(`${label} ${JSON.stringify(input.read())} | ${said.join(' / ')}`);
  };
  const at = (
    type: Parameters<typeof pointer>[1],
    id: number,
    x: number,
    y: number
  ) => pointer(el, type, { pointerId: id, clientX: x, clientY: y });

  read('nothing');
  at('pointerdown', 1, w * 0.2, h * 0.8);
  read('thumb down');
  at('pointermove', 1, w * 0.2 + 30, h * 0.8 - 20);
  read('thumb moved');
  at('pointermove', 1, w * 0.2 + 300, h * 0.8);
  read('thumb far');
  at('pointerdown', 2, w * 0.7, h * 0.3);
  at('pointermove', 2, w * 0.7 + 12, h * 0.3 - 5);
  at('pointermove', 2, w * 0.7 + 20, h * 0.3 - 9);
  read('look');
  read('look still held');
  at('pointerdown', 3, w * 0.1, h * 0.5);
  at('pointermove', 3, w * 0.1 + 4, h * 0.5);
  read('second thumb looks');
  at('pointerup', 3, 0, 0);
  at('pointerup', 2, 0, 0);
  at('pointerup', 1, 0, 0);
  read('all up');
  at('pointerdown', 4, 2, 3);
  read('thumb at the corner');
  at('pointercancel', 4, 0, 0);
  steering = false;
  at('pointerdown', 5, w * 0.2, h * 0.8);
  at('pointermove', 5, w * 0.2 + 10, h * 0.8);
  read('not steering looks');
  at('pointerup', 5, 0, 0);
  steering = true;
  hands.leftHanded = true;
  hands.sensitivity = 2;
  at('pointerdown', 6, w * 0.2, h * 0.8);
  at('pointermove', 6, w * 0.2 + 10, h * 0.8 + 3);
  at('pointerdown', 7, w * 0.9, h * 0.8);
  at('pointermove', 7, w * 0.9 - 10, h * 0.8);
  read('left handed');
  el.dispatchEvent(
    Object.assign(new FakeEvent('lostpointercapture'), {
      pointerId: 7,
    }) as unknown as Event
  );
  at('pointerup', 6, 0, 0);
  at('pointerup', 7, 0, 0);
  at('pointerup', 9, 0, 0);
  hands.leftHanded = false;
  hands.sensitivity = 1;
  key('keydown', 'KeyD');
  key('keydown', 'ArrowUp');
  read('keys');
  key('keyup', 'KeyD');
  key('keydown', 'KeyA');
  key('keydown', 'Space');
  read('keys left, space');
  key('keyup', 'KeyA');
  key('keyup', 'ArrowUp');
  key('keyup', 'Space');
  read('keys up');
  input.fire(true);
  read('fire held');
  input.fire(false);
  read('fire let go');
  input.fire(true);
  input.fire(false);
  read('fire tapped');
  read('fire after');
  input.aim(3, -2, true);
  input.aim(1, 1, true);
  read('aiming');
  input.aim(0, 0, false);
  read('aimed');
  input.heal(2);
  input.gust();
  read('heal and gust');
  read('after heal and gust');
  key('keydown', 'KeyW');
  at('pointerdown', 8, w * 0.2, h * 0.8);
  at('pointerdown', 10, w * 0.8, h * 0.5);
  input.fire(true);
  input.aim(2, 2, true);
  dispatchEvent(new FakeEvent('blur') as unknown as Event);
  read('blurred');
  at('pointermove', 10, w * 0.8 + 5, h * 0.5);
  read('after blur');
  input.dispose();
  key('keydown', 'KeyD');
  read('disposed');
  pin('read', log);
});
