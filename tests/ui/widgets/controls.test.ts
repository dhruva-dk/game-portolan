import { page } from '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeEvent, pointer } from '../base/dom.ts';
import { frame, now, pinsFor, run } from '../base/drive.ts';
import { svgNode } from '../../../src/ui/draw/ink.ts';
import {
  holdable,
  repeated,
  unpressed,
} from '../../../src/ui/widgets/stepper.ts';
import {
  bindSlider,
  sliderFace,
  slid,
  unslid,
} from '../../../src/ui/widgets/slider.ts';
import { field, typedIn, untyped } from '../../../src/ui/widgets/field.ts';
import { MOTION } from '../../../src/ui/base/tokens.ts';

const pin = pinsFor(import.meta.url);

const layer = () => {
  const host = page.document.createElement('div');
  page.document.body.append(host);
  return host as unknown as HTMLElement;
};

test('a held step fires once at once, then after its delay faster and faster in bursts, and stops on lift, cancel or leave', async () => {
  const svg = svgNode(100, 40, '<g id="more"></g>');
  layer().append(svg);
  const el = svg.querySelector<SVGElement>('#more');
  const from = now(),
    fired: string[] = [];
  holdable(el, (times) => fired.push(`${now() - from} x${times}`), 'more');
  const g = el as unknown as HTMLElement;
  const log: string[] = [];
  pointer(g, 'pointerdown', { pointerId: 1 });
  log.push(`down ${g.classList.contains('down')} ${fired.join(',')}`);
  await run(3000);
  pointer(g, 'pointerup', { pointerId: 1 });
  log.push(`up ${g.classList.contains('down')} ${fired.length}`);
  await run(500);
  log.push(`after ${fired.length}`);
  pointer(g, 'pointerdown', { pointerId: 2 });
  await run(600);
  pointer(g, 'pointerdown', { pointerId: 3 });
  await run(600);
  for (const end of ['pointercancel', 'pointerleave'] as const) {
    g.dispatchEvent(new FakeEvent(end) as unknown as Event);
    log.push(`${end} ${g.classList.contains('down')} ${fired.length}`);
    await run(400);
    pointer(g, 'pointerdown', { pointerId: 4 });
    await run(450);
  }
  pointer(g, 'pointerup', { pointerId: 4 });
  await run(500);
  log.push(`end ${fired.length}`);
  pin('held', [...log, ...fired]);
});

test('a slider follows its finger, answers each move, and on lift settles where the owner keeps it', async () => {
  const track = { x: 20, w: 200 };
  const svg = svgNode(240, 60, sliderFace('loud', track, 30, 0.5));
  layer().append(svg);
  const calls: string[] = [];
  bindSlider(svg, 'loud', track, {
    move: (share) => calls.push(`move ${share.toFixed(3)}`),
    done(share) {
      calls.push(`done ${share.toFixed(3)}`);
      return Math.round(share * 4) / 4;
    },
  });
  const g = svg.querySelector('#loud') as unknown as HTMLElement;
  const thumb = svg.querySelector('#loud-thumb'),
    fill = svg.querySelector('#loud-fill');
  const seen = (label: string) =>
    `${label} | ${g.getAttribute('class')} | ${thumb?.getAttribute('transform')} | ${fill?.getAttribute('width')} | ${calls.splice(0).join(',')}`;
  const log = [seen('drawn')];
  pointer(g, 'pointerdown', { pointerId: 1, clientX: 40 });
  log.push(seen('down'));
  pointer(g, 'pointermove', { pointerId: 2, clientX: 200 });
  log.push(seen('other finger'));
  for (const x of [60, 90, 130, 700]) {
    pointer(g, 'pointermove', { pointerId: 1, clientX: x });
    log.push(seen(`move ${x}`));
  }
  pointer(g, 'pointermove', { pointerId: 1, clientX: 150 });
  pointer(g, 'pointerup', { pointerId: 2, clientX: 150 });
  log.push(seen('other lifted'));
  pointer(g, 'pointerup', { pointerId: 1, clientX: 150 });
  log.push(seen('lifted'));
  await frame();
  pointer(g, 'pointermove', { pointerId: 1, clientX: 30 });
  log.push(seen('moved after lift'));
  pointer(g, 'pointerdown', { pointerId: 5, clientX: 100 });
  pointer(g, 'pointercancel', { pointerId: 5, clientX: 100 });
  log.push(seen('cancelled'));
  pin('slider', log);
});

test('a field shows what it is set to, types a name in letter by letter when it arrives, and stops rolling when typed into', async () => {
  const host = layer();
  const changed: string[] = [];
  const f = field(host, 10, 30, 200, {
    most: 12,
    value: 'Anne',
    name: 'name',
    changed: (v) => changed.push(v),
  });
  const log = [`start ${f.value()}`];
  f.set('Bonny');
  log.push(`set ${f.value()}`);
  f.set('Grace O', true);
  log.push(`arrive ${JSON.stringify(f.value())}`);
  for (let i = 0; i < 18; i++) {
    await frame();
    log.push(`${i} ${f.value()}`);
  }
  f.set('Mary Read', true);
  for (let i = 0; i < 4; i++) await frame();
  log.push(`rolling ${f.value()}`);
  f.input.value = 'Mar!';
  f.input.dispatchEvent(new FakeEvent('input') as unknown as Event);
  await run(500);
  log.push(`typed ${f.value()} ${changed.join(',')}`);
  f.input.dispatchEvent(new FakeEvent('focus') as unknown as Event);
  log.push(`focus ${f.el.className}`);
  f.input.dispatchEvent(new FakeEvent('blur') as unknown as Event);
  log.push(`blur ${f.el.className}`);
  f.set('', true);
  await run(100);
  log.push(`empty ${JSON.stringify(f.value())}`);
  f.set('Ching', true);
  await frame();
  f.set('Shih');
  await run(300);
  log.push(`set mid-roll ${f.value()}`);
  pin('field', log);
  assert.ok(log.length > 0);
});

test('a press repeats nothing until its delay, then once per gap, the gap shrinking to its least and the times growing in bursts', () => {
  const { delay, first, least } = MOTION.hold;
  const pressed = repeated(unpressed, { type: 'Press', at: 100 });
  assert.deepEqual(
    [pressed.down, pressed.fired, pressed.times, pressed.frames],
    [true, 1, 1, true]
  );
  assert.equal(
    repeated(pressed, { type: 'Frame', at: 100 + delay - 1 }),
    pressed
  );
  const once = repeated(pressed, { type: 'Frame', at: 100 + delay });
  assert.equal(once.fired, 2);
  assert.ok(once.gap < first);
  let s = once;
  for (let at = 100 + delay; s.count < 80; at += 16)
    s = repeated(s, { type: 'Frame', at });
  assert.equal(s.gap, least);
  assert.equal(s.times, MOTION.hold.burst[0].times);
  const lifted = repeated(s, { type: 'Lift' });
  assert.deepEqual([lifted.down, lifted.frames], [false, false]);
  assert.equal(repeated(lifted, { type: 'Lift' }), lifted);
  assert.equal(repeated(lifted, { type: 'Frame', at: 1e6 }), lifted);
});

test('a slide belongs to the finger that pressed it: other fingers neither move nor settle it, and it settles where its owner keeps it', () => {
  const pressed = slid(unslid, { type: 'Press', id: 1, share: 0.2 });
  assert.equal(slid(pressed, { type: 'Move', id: 2, share: 0.9 }), pressed);
  assert.equal(slid(pressed, { type: 'Settle', id: 2, kept: 0.9 }), pressed);
  const moved = slid(pressed, { type: 'Move', id: 1, share: 0.6 });
  assert.deepEqual(moved, { held: 1, share: 0.6 });
  assert.deepEqual(slid(moved, { type: 'Settle', id: 1, kept: 0.5 }), {
    held: -1,
    share: 0.5,
  });
});

test('a field set to arrive shows one more letter each time a letter is due, catching up after a long frame, and typing stops it', () => {
  const { letter } = MOTION.roll;
  const arriving = typedIn(untyped('Anne'), {
    type: 'Set',
    value: 'Grace',
    arrive: true,
    at: 0,
  });
  assert.deepEqual([arriving.shown, arriving.frames], [0, true]);
  const early = typedIn(arriving, { type: 'Frame', at: letter - 1 });
  assert.equal(early, arriving);
  const two = typedIn(arriving, { type: 'Frame', at: 2 * letter });
  assert.equal(two.shown, 2);
  const all = typedIn(two, { type: 'Frame', at: 100 * letter });
  assert.deepEqual([all.shown, all.frames], [5, false]);
  const typed = typedIn(two, { type: 'Typed', value: 'Gr!' });
  assert.deepEqual([typed.value, typed.shown, typed.frames], ['Gr!', 3, false]);
  const focused = typedIn(typed, { type: 'Focus', on: true });
  assert.equal(focused.typing, true);
  assert.equal(typedIn(focused, { type: 'Focus', on: true }), focused);
});
