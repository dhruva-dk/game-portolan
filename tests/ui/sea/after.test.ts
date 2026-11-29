import '../base/installed.ts';
import { test } from 'node:test';
import { animating, fingerprint, tree } from '../base/dom.ts';
import { pinsFor, quiet, run, tap } from '../base/drive.ts';
import { uiLayer } from '../../../src/ui/base/page.ts';
import { createAfter } from '../../../src/ui/sea/sunk-menu.ts';
import { createSettling } from '../../../src/ui/sea/fast-forward.ts';

const pin = pinsFor(import.meta.url);

const drawn = (el: unknown, label: string, said: string[]) =>
  `${label} | ${fingerprint(tree(el))} | moving ${animating(el).length} | ${said.splice(0).join(',')}`;

test('the sunk menu rises, switches to watching and back, and tells its taps', async () => {
  uiLayer();
  const said: string[] = [];
  const after = createAfter({
    watch: () => said.push('watch'),
    result: () => said.push('result'),
    switch: (by) => said.push(`switch ${by}`),
  });
  const log: string[] = [];
  log.push(drawn(after.el, 'made', said));
  after.show(true);
  log.push(drawn(after.el, 'rising', said));
  await quiet();
  log.push(drawn(after.el, 'shown', said));
  after.show(true);
  log.push(drawn(after.el, 'shown again', said));
  await tap('watch');
  log.push(drawn(after.el, 'watch tapped', said));
  after.show(true, true);
  await quiet();
  log.push(drawn(after.el, 'watching', said));
  await tap('next-ship');
  await tap('previous-ship');
  log.push(drawn(after.el, 'switched', said));
  after.show(false, true);
  log.push(drawn(after.el, 'falling', said));
  await quiet();
  log.push(drawn(after.el, 'gone', said));
  after.show(true, false);
  await quiet();
  await tap('settle');
  log.push(drawn(after.el, 'settle tapped', said));
  after.show(false);
  await quiet();
  after.el.remove();
  pin('after', log);
});

test('the settling card dims in, counts the storm and the ships, ticks fewer, stamps once settled and dims out', async () => {
  const layer = uiLayer();
  const settling = createSettling();
  const host = layer.lastElementChild;
  const log: string[] = [];
  const at = (label: string) => log.push(drawn(host, label, []));
  at('made');
  settling.show(true);
  at('showing');
  settling.update(40.2, 9);
  at('first count');
  await run(300);
  settling.update(39.9, 9);
  at('same second, same ships');
  settling.update(38.1, 7);
  at('fewer');
  settling.update(38.0, 8);
  at('more');
  await run(1500);
  at('risen');
  settling.show(true);
  at('shown again');
  settling.settled();
  at('settled');
  await run(800);
  settling.settled();
  at('settled twice');
  settling.show(false);
  at('dimming');
  await run(2000);
  at('dimmed');
  host?.remove();
  pin('settling', log);
});
