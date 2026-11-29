import { page } from '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeWheelEvent, pointer } from '../base/dom.ts';
import { frame, now, pinsFor, run } from '../base/drive.ts';
import { snapshot } from '../../../src/ui/base/trace.ts';
import { createList } from '../../../src/ui/widgets/list.ts';

const pin = pinsFor(import.meta.url);
const ROW = 40;
const BOX = { x: 0, y: 0, w: 300, h: 200 };

function made(count: number) {
  const parent = page.document.createElement('div');
  page.document.body.append(parent);
  const host = parent as unknown as HTMLElement;
  const list = createList(host, BOX, ROW);
  const rows = Array.from({ length: count }, () => {
    const r = page.document.createElement('div');
    r.className = 'down';
    return r as unknown as HTMLElement;
  });
  list.show(rows);
  const [strip, thumb] = Array.from(list.el.children) as HTMLElement[];
  const seen = (label: string) =>
    `${label} | ${strip.style.transform} ${strip.style.height} | ${Array.from(
      strip.children,
      (r) => ((r as HTMLElement).hidden ? 'h' : 's')
    ).join(
      ''
    )} | thumb ${thumb.style.height} ${thumb.style.transform} ${thumb.style.opacity} | down ${
      list.el.querySelectorAll('.down').length
    } | timers ${JSON.stringify(snapshot(false).timers)}`;
  return { list, rows, seen, host };
}

const timed = () =>
  ((snapshot(false).timers as string[] | undefined) ?? []).length > 0;

const at = (y: number, t: number, id = 1) => ({
  pointerId: id,
  clientX: 10,
  clientY: y,
  timeStamp: t,
});

test('a list dragged up follows the finger, flings on lift, coasts to rest and hides its thumb after lingering', async () => {
  const { list, seen } = made(20);
  const log = [seen('shown')];
  pointer(list.el, 'pointerdown', at(150, now()));
  log.push(seen('down'));
  pointer(list.el, 'pointermove', at(145, now() + 4));
  log.push(seen('within the tap'));
  pointer(list.el, 'pointermove', at(130, now() + 8));
  log.push(seen('past the tap'));
  for (let i = 1; i <= 4; i++) {
    await frame();
    pointer(list.el, 'pointermove', at(130 - 30 * i, now()));
    log.push(seen(`moved ${i}`));
  }
  pointer(list.el, 'pointerup', at(10, now()));
  log.push(seen('lifted'));
  for (let i = 0; i < 80 && !timed(); i++) {
    await frame();
    log.push(seen(`coast ${i}`));
  }
  await run(2000);
  log.push(seen('rested'));
  assert.equal(list.near(0), false);
  pin('drag', log);
});

test('a list pulled past its top stretches and springs back, a second finger is ignored and a cancel ends the drag', async () => {
  const { list, seen } = made(20);
  const log = [seen('shown')];
  pointer(list.el, 'pointerdown', at(20, now()));
  pointer(list.el, 'pointerdown', at(60, now(), 2));
  pointer(list.el, 'pointermove', at(40, now() + 10));
  for (let i = 1; i <= 3; i++) {
    await frame();
    pointer(list.el, 'pointermove', at(40 + 40 * i, now()));
    pointer(list.el, 'pointermove', at(400, now(), 2));
    log.push(seen(`pulled ${i}`));
  }
  pointer(list.el, 'pointerup', at(0, now(), 2));
  log.push(seen('other lifted'));
  await run(500);
  pointer(list.el, 'pointercancel', at(160, now()));
  log.push(seen('cancelled'));
  for (let i = 0; i < 60 && !timed(); i++) {
    await frame();
    log.push(seen(`spring ${i}`));
  }
  await run(2000);
  log.push(seen('rested'));
  assert.equal(list.near(0), true);
  pin('pull', log);
});

test('a wheel scrolls within bounds at once and a tap without moving only lingers the thumb', async () => {
  const { list, seen } = made(20);
  const log = [seen('shown')];
  list.el.dispatchEvent(
    new FakeWheelEvent('wheel', { deltaY: 120 }) as unknown as Event
  );
  log.push(seen('wheeled'));
  await run(300);
  list.el.dispatchEvent(
    new FakeWheelEvent('wheel', { deltaY: 5000 }) as unknown as Event
  );
  log.push(seen('wheeled far'));
  await run(2000);
  log.push(seen('rested'));
  pointer(list.el, 'pointerdown', at(100, now()));
  pointer(list.el, 'pointerup', at(100, now() + 50));
  log.push(seen('tapped'));
  await run(2000);
  log.push(seen('tapped rested'));
  pin('wheel', log);
});

test('a list sent to a row glides there, a row sent at once jumps, a drag stops a glide and fewer rows pull it back in bounds', async () => {
  const { list, rows, seen } = made(20);
  const log = [seen('shown')];
  list.to(15);
  log.push(seen('to 15'));
  for (let i = 0; i < 6; i++) {
    await frame();
    log.push(seen(`glide ${i}`));
  }
  pointer(list.el, 'pointerdown', at(100, now()));
  log.push(seen('caught'));
  pointer(list.el, 'pointerup', at(100, now()));
  await run(2000);
  log.push(seen('caught rested'));
  list.to(18);
  await run(2000);
  log.push(seen('at 18'));
  assert.deepEqual(
    rows.map((_, i) => list.near(i)),
    rows.map((_, i) => i >= 15)
  );
  list.to(2, true);
  log.push(seen('to 2 at once'));
  list.to(19, true);
  list.show(rows.slice(0, 8));
  log.push(seen('eight rows'));
  list.show(rows.slice(0, 3));
  log.push(seen('three rows'));
  list.el.dispatchEvent(
    new FakeWheelEvent('wheel', { deltaY: 120 }) as unknown as Event
  );
  log.push(seen('three wheeled'));
  await run(2000);
  log.push(seen('three rested'));
  pin('to', log);
});
