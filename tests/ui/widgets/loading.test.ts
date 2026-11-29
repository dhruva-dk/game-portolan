import { page } from '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, tree } from '../base/dom.ts';
import { quiet, run } from '../base/drive.ts';
import {
  covered,
  covering,
  createLoading,
} from '../../../src/ui/widgets/loading.ts';
import { INK } from '../../../src/ui/draw/ink.ts';

const loading = createLoading();
const el = page.document.body.lastElementChild as unknown as HTMLElement;
const needle = el.querySelector('.needle') as unknown as Element;
const swinging = () =>
  needle
    .getAnimations()
    .filter((a) => a.playState === 'running')
    .map((a) => a.effect?.getComputedTiming().iterations);

test('the cover arrives shown, its needle swinging without end', async () => {
  assert.equal(el.hidden, false);
  assert.deepEqual(swinging(), [Infinity]);
  assert.equal(fingerprint(tree(el)), '501b8043e9c640bf');
  await run(100);
});

test('hiding fades the cover, settles the needle and hides it once still', async () => {
  let done = false;
  const hidden = loading.show(false).then(() => (done = true));
  await run(16);
  assert.equal(el.style.opacity, '0');
  assert.deepEqual(swinging(), []);
  assert.equal(done, false);
  await quiet();
  await hidden;
  assert.equal(el.hidden, true);
  assert.equal(
    (needle as unknown as HTMLElement).style.transform,
    'rotate(0deg)'
  );
});

test('showing again mid-fade settles the earlier promise and swings again', async () => {
  const first = loading.show(false);
  const again = loading.show(true);
  await first;
  await run(16);
  assert.equal(el.hidden, false);
  assert.deepEqual(swinging(), [Infinity]);
  await quiet();
  await again;
  assert.equal(el.style.opacity, '1');
});

test('a refused save inks the marks red, and recovery inks them back', () => {
  const inked = () =>
    Array.from(el.querySelectorAll('.mark [stroke]'), (p) =>
      p.getAttribute('stroke')
    );
  const before = inked();
  loading.refused(true);
  assert.ok(inked().includes(INK.rubric));
  assert.ok(!inked().includes(INK.iron));
  loading.refused(false);
  assert.deepEqual(inked(), before);
});

test('the cover is hidden only once a hide has gone still, a show unhides it at once, and a repeated show or refusal changes nothing', () => {
  const hiding = covered(covering, { type: 'Show', on: false, instant: false });
  assert.deepEqual(hiding, { ...covering, shown: false });
  const hidden = covered(hiding, { type: 'Still' });
  assert.equal(hidden.hidden, true);
  assert.equal(covered(hidden, { type: 'Still' }), hidden);
  const shown = covered(hidden, { type: 'Show', on: true, instant: false });
  assert.deepEqual([shown.shown, shown.hidden], [true, false]);
  assert.equal(covered(shown, { type: 'Still' }), shown);
  assert.equal(
    covered(shown, { type: 'Show', on: true, instant: false }),
    shown
  );
  const refused = covered(shown, { type: 'Refused', on: true });
  assert.equal(refused.refused, true);
  assert.equal(covered(refused, { type: 'Refused', on: true }), refused);
});
