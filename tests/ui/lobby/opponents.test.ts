import '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animating, fingerprint, tree } from '../base/dom.ts';
import { pinsFor, quiet, tap } from '../base/drive.ts';
import { createOpponents } from '../../../src/ui/lobby/opponents.ts';
import type { LobbyCalls } from '../../../src/ui/lobby/calls.ts';
import {
  opponentsView,
  teamSheetView,
} from '../../../src/career/views/opponents.ts';
import { rehearsed } from '../../../tools/career/staging.ts';

const pin = pinsFor(import.meta.url);

const career = rehearsed('test', 1);

function heardCalls(said: string[]): LobbyCalls {
  return {
    send: () => null,
    open: (screen, argument) =>
      void said.push(`open ${screen} ${JSON.stringify(argument ?? null)}`),
    close: () => void said.push('close'),
    enlarge: (card) => void said.push(`enlarge ${card}`),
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
}

test('the standings ink in, choose a tapped team, shake a chosen one, bring a far team into view, ink again when opened and unchoose on reset', async () => {
  const said: string[] = [];
  const opponents = createOpponents(heardCalls(said));
  const log: string[] = [];
  const at = (label: string) =>
    log.push(
      `${label} | ${fingerprint(tree(opponents.el))} | moving ${animating(opponents.el).length} | ${said.splice(0).join(',')}`
    );
  const v = opponentsView(career);
  const near = v.rows[v.open + 1],
    far = v.rows[0];
  assert.ok(near && far && v.rows.length > 2);
  const sheetOf = (team: number) => ({
    view: teamSheetView(career, team),
    enlarged: null,
  });
  opponents.el.hidden = false;
  at('made');
  opponents.open();
  opponents.show(v, null);
  at('inking');
  await quiet();
  at('inked');
  opponents.show(v, null);
  at('same again');
  await tap(`row-${near.place}`);
  at('tapped');
  opponents.show(v, sheetOf(near.team));
  await quiet();
  at('sheet open');
  await tap(`row-${near.place}`);
  at('tapped the chosen');
  await quiet();
  opponents.show(v, sheetOf(far.team));
  at('bringing');
  await quiet();
  at('brought');
  opponents.show({ ...v, mean: v.mean + 1 }, sheetOf(far.team));
  at('redrawn');
  await quiet();
  opponents.reset();
  at('reset while open');
  await quiet();
  opponents.show(v, sheetOf(far.team));
  at('reshown');
  await quiet();
  opponents.show(v, null);
  await quiet();
  at('closed');
  opponents.reset();
  at('reset');
  opponents.open();
  opponents.show(v, sheetOf(near.team));
  at('opened again');
  await quiet();
  at('inked again');
  opponents.reset();
  await quiet();
  opponents.el.remove();
  pin('opponents', log);
});
