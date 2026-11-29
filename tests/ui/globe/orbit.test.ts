import { page } from '../base/installed.ts';
import { test } from 'node:test';
import { FakeWheelEvent, pointer } from '../base/dom.ts';
import { pinsFor } from '../base/drive.ts';
import { createOrbit } from '../../../src/ui/globe/globe.ts';

const pin = pinsFor(import.meta.url);

function made() {
  const el = page.document.createElement('div');
  page.document.body.append(el);
  const root = el as unknown as HTMLElement;
  const taps: string[] = [];
  const orbit = createOrbit(root, {
    f: () => 300,
    tap: (x, y) => taps.push(`${x},${y}`),
  });
  const seen = (label: string) =>
    `${label} | ${[
      orbit.spin.lat,
      orbit.spin.lon,
      orbit.spin.vLat,
      orbit.spin.vLon,
      orbit.d,
    ]
      .map((n) => n.toFixed(6))
      .join(' ')} | held ${orbit.held} | taps ${taps.join(' ')}`;
  return { root, orbit, seen };
}

const at = (x: number, y: number, t: number, id = 1) => ({
  pointerId: id,
  clientX: x,
  clientY: y,
  timeStamp: t,
});

test('the orbit turns under a dragged finger, flings on a quick lift, coasts to rest and stops on a slow lift', () => {
  const { root, orbit, seen } = made();
  orbit.reset([0, 0, 1]);
  const log = [seen('reset')];
  pointer(root, 'pointerdown', at(100, 100, 0));
  log.push(seen('down'));
  pointer(root, 'pointermove', at(102, 101, 8));
  log.push(seen('within the tap'));
  for (let i = 1; i <= 5; i++) {
    pointer(root, 'pointermove', at(102 + 20 * i, 101 + 6 * i, 8 + 16 * i));
    log.push(seen(`moved ${i}`));
  }
  pointer(root, 'pointerup', at(202, 131, 100));
  log.push(seen('flung'));
  for (let i = 0; i < 30; i++) {
    orbit.step(1 / 60);
    if (i % 5 === 0) log.push(seen(`coast ${i}`));
  }
  pointer(root, 'pointerdown', at(100, 100, 200));
  log.push(seen('caught'));
  pointer(root, 'pointermove', at(140, 60, 216));
  pointer(root, 'pointerup', at(140, 60, 400));
  log.push(seen('slow lift'));
  orbit.step(1 / 60);
  log.push(seen('rest'));
  pointer(root, 'pointermove', at(10, 10, 500));
  log.push(seen('unknown finger'));
  pin('drag', log);
});

test('a tap is told where it fell, a cancel or a drag is not, and a second finger ends the tap', () => {
  const { root, orbit, seen } = made();
  orbit.reset([1, 0, 0]);
  const log = [seen('reset')];
  pointer(root, 'pointerdown', at(50, 60, 0));
  pointer(root, 'pointerup', at(51, 61, 40));
  log.push(seen('tapped'));
  pointer(root, 'pointerdown', at(50, 60, 100));
  pointer(root, 'pointercancel', at(50, 60, 140));
  log.push(seen('cancelled'));
  pointer(root, 'pointerdown', at(50, 60, 200));
  pointer(root, 'pointerdown', at(150, 60, 210, 2));
  pointer(root, 'pointerup', at(50, 60, 220));
  pointer(root, 'pointerup', at(150, 60, 230, 2));
  log.push(seen('two fingers'));
  pointer(root, 'pointerdown', at(50, 60, 300));
  orbit.clear();
  pointer(root, 'pointerup', at(50, 60, 320));
  log.push(seen('cleared'));
  pin('tap', log);
});

test('two fingers pinch the orbit nearer and turn it by half their motion, the wheel draws it out, and steps fly to the reach wanted', () => {
  const { root, orbit, seen } = made();
  orbit.reset([0, 1, 0]);
  const log = [seen('reset')];
  pointer(root, 'pointerdown', at(100, 200, 0));
  pointer(root, 'pointerdown', at(300, 200, 5, 2));
  for (let i = 1; i <= 4; i++) {
    pointer(root, 'pointermove', at(300 + 30 * i, 200 + 4 * i, 5 + 16 * i, 2));
    pointer(root, 'pointermove', at(100 - 30 * i, 200, 6 + 16 * i));
    log.push(seen(`spread ${i}`));
  }
  pointer(root, 'pointermove', at(102 - 120, 200, 90));
  log.push(seen('close pair'));
  for (let i = 0; i < 20; i++) {
    orbit.step(1 / 60);
    if (i % 4 === 0) log.push(seen(`fly ${i}`));
  }
  pointer(root, 'pointerup', at(0, 0, 100));
  pointer(root, 'pointerup', at(0, 0, 110, 2));
  root.dispatchEvent(
    new FakeWheelEvent('wheel', { deltaY: 300 }) as unknown as Event
  );
  log.push(seen('wheeled'));
  for (let i = 0; i < 20; i++) {
    orbit.step(1 / 30);
    if (i % 4 === 0) log.push(seen(`out ${i}`));
  }
  orbit.aim([0, 0, -1]);
  log.push(seen('aimed'));
  pin('pinch', log);
});
