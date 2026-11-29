import '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animating, fingerprint, tree } from '../base/dom.ts';
import { pinsFor, quiet, rested, run, tap, taps } from '../base/drive.ts';
import { createPaper } from '../../../src/ui/lobby/paper.ts';
import type { LobbyCalls } from '../../../src/ui/lobby/calls.ts';
import { paperView } from '../../../src/career/views/paper.ts';
import { teamSheetView } from '../../../src/career/views/opponents.ts';
import { rehearsed } from '../../../tools/career/staging.ts';

const pin = pinsFor(import.meta.url);

const career = rehearsed('test', 1);

test('a paper is thrown, refuses its continue until ready, opens a link, fades for a sheet, is tossed, and comes back as a special edition', async () => {
  const said: string[] = [];
  const calls: LobbyCalls = {
    send: (command) => {
      said.push(command.type);
      return null;
    },
    open: (screen, argument) =>
      void said.push(`open ${screen} ${JSON.stringify(argument ?? null)}`),
    close: () => void said.push('close'),
    enlarge: () => undefined,
    stop: () => undefined,
    replay: () => undefined,
    scene: {
      wear: () => undefined,
      planet: () => undefined,
      jolt: () => undefined,
    },
    chart: () => null,
    marks: () => null,
  };
  const paper = createPaper(calls);
  const log: string[] = [];
  const at = (label: string) =>
    log.push(
      `${label} | hidden ${paper.el.hidden} | ${fingerprint(tree(paper.el))} | moving ${animating(paper.el).length} | ${said.splice(0).join(',')}`
    );
  const v = paperView(career);
  at('made');
  paper.show(v);
  at('thrown');
  await run(120);
  at('thrown on');
  await tap('continue');
  at('continue waiting');
  await quiet();
  at('settled');
  paper.ready();
  at('ready');
  paper.ready();
  at('ready again');
  await quiet();
  const link = taps().find((t) => /^link-/.test(t));
  assert.ok(link);
  await tap(link);
  at('link');
  paper.sheet({ view: teamSheetView(career, 1), enlarged: null });
  at('sheet');
  await run(150);
  at('sheet on');
  await rested();
  at('sheet settled');
  paper.sheet(null);
  at('sheet gone');
  await rested();
  at('sheet gone settled');
  await tap('continue');
  at('continue');
  paper.hide();
  at('tossed');
  await run(150);
  at('tossed on');
  await rested();
  at('hidden');
  paper.show({ ...v, kind: 'special' });
  at('special');
  await run(200);
  at('special on');
  await tap('continue');
  at('special continue');
  await rested();
  at('special settled');
  paper.show(v);
  at('again');
  paper.hide();
  paper.show(v);
  at('back before hidden');
  await rested();
  at('back settled');
  paper.hide();
  await rested();
  paper.el.remove();
  pin('paper', log);
});
