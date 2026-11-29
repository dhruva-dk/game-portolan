import { page } from '../base/installed.ts';
import { test } from 'node:test';
import { canvasCalls, fingerprint, tree } from '../base/dom.ts';
import { pinsFor, quiet, run } from '../base/drive.ts';
import { createVeil } from '../../../src/ui/widgets/veil.ts';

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
