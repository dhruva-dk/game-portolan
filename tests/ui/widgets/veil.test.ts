import { page } from '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canvasCalls, fingerprint, tree } from '../base/dom.ts';
import { pinsFor, quiet, run } from '../base/drive.ts';
import { createVeil, unveiled, veiled } from '../../../src/ui/widgets/veil.ts';

const pin = pinsFor(import.meta.url);

test('a veil waits for a cover, holds one picture over the act and fades it, and ignores a picture with nothing to cover', async () => {
  const veil = createVeil();
  const el = page.document.querySelector('canvas.screen');
  const picture = page.document.createElement('canvas') as unknown as {
    width: number;
    height: number;
  };
  picture.width = 120;
  picture.height = 80;
  const log: string[] = [];
  const acts: string[] = [];
  const at = (label: string) =>
    log.push(
      `${label} | waiting ${veil.waiting} | ${el ? fingerprint(tree(el)) : 'none'} | ink ${el ? fingerprint(JSON.stringify(canvasCalls(el))) : ''} | acts ${acts.join(' ')}`
    );
  at('made');
  veil.hold(picture as unknown as HTMLCanvasElement);
  at('held with nothing');
  veil.cover(() => acts.push('one'));
  at('covered');
  veil.cover(() => acts.push('two'));
  at('covered again');
  veil.hold(picture as unknown as HTMLCanvasElement);
  at('held');
  await run(100);
  at('fading');
  await quiet();
  at('faded');
  veil.hold(picture as unknown as HTMLCanvasElement);
  at('held again');
  pin('veil', log);
});

test('a veil keeps the last cover until a picture comes, then holds that picture over that act once', () => {
  const one = () => undefined,
    two = () => undefined,
    picture = page.document.createElement(
      'canvas'
    ) as unknown as HTMLCanvasElement;
  assert.equal(veiled(unveiled, { type: 'Hold', picture }), unveiled);
  const covered = veiled(veiled(unveiled, { type: 'Cover', act: one }), {
    type: 'Cover',
    act: two,
  });
  assert.equal(covered.waiting, two);
  const held = veiled(covered, { type: 'Hold', picture });
  assert.deepEqual(held, { waiting: null, held: { act: two, picture } });
  assert.equal(veiled(held, { type: 'Hold', picture }), held);
});
