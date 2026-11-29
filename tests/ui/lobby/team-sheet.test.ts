import '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animating, fingerprint, tree } from '../base/dom.ts';
import { pinsFor, quiet, run } from '../base/drive.ts';
import { uiLayer } from '../../../src/ui/base/page.ts';
import { createTeamSheet } from '../../../src/ui/lobby/team-sheet.ts';
import type { LobbyCalls } from '../../../src/ui/lobby/calls.ts';
import {
  teamSheetView,
  type SheetCard,
  type TeamSheetView,
} from '../../../src/career/views/opponents.ts';
import type { CardView } from '../../../src/career/views/card.ts';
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

const withCard = (
  v: TeamSheetView,
  i: number,
  patch: Partial<SheetCard>
): TeamSheetView => ({
  ...v,
  cards: v.cards.map((c, at) => (at === i ? { ...c, ...patch } : c)),
});

test('a team sheet deals in, grows a card, resolves and stamps it, shrinks it, swaps teams, goes away and resets', async () => {
  const layer = uiLayer();
  const host = document.createElement('div');
  layer.append(host);
  const said: string[] = [];
  const sheets = createTeamSheet(heardCalls(said), host, { closable: true });
  const log: string[] = [];
  const at = (label: string) =>
    log.push(
      `${label} | team ${sheets.team()} | ${fingerprint(tree(host))} | moving ${animating(host).length} | ${said.splice(0).join(',')}`
    );
  const one = teamSheetView(career, 1),
    two = teamSheetView(career, 2);
  const first = one.cards.findIndex((c) => c.card !== null && !c.helm);
  assert.ok(first >= 0);
  const sharp = one.cards[first].card;
  assert.ok(sharp);
  const widened = (c: CardView): CardView => ({
    ...c,
    stars: { lo: 0, hi: 5 },
    stats: c.stats.map((s) => ({ ...s, value: { lo: 0, hi: 100 } })),
  });
  const vague = withCard(one, first, {
    exact: false,
    pinned: false,
    card: widened(sharp),
  });
  at('made');
  sheets.show({ view: vague, enlarged: null });
  at('opened');
  await quiet();
  at('dealt');
  sheets.show({ view: vague, enlarged: null });
  at('same again');
  sheets.show({ view: vague, enlarged: first });
  at('growing');
  await quiet();
  at('grown');
  sheets.show({
    view: withCard(vague, first, { card: sharp, exact: true }),
    enlarged: first,
  });
  at('resolving');
  await run(120);
  at('resolving on');
  await quiet();
  at('resolved');
  sheets.show({
    view: withCard(vague, first, { card: sharp, exact: true, pinned: true }),
    enlarged: first,
  });
  at('stamped');
  await quiet();
  sheets.show({
    view: withCard(vague, first, { card: sharp, exact: true, pinned: true }),
    enlarged: null,
  });
  at('shrinking');
  await quiet();
  at('shrunk');
  sheets.show({ view: vague, enlarged: first });
  await quiet();
  at('grown again');
  sheets.show({ view: withCard(vague, first, { card: null }), enlarged: null });
  at('shrunk at once');
  await quiet();
  sheets.show({ view: one, enlarged: first });
  await quiet();
  sheets.show({ view: two, enlarged: first });
  at('swapping');
  await quiet();
  at('swapped');
  sheets.show({
    view: withCard(two, first, {
      exact: false,
      card: widened(two.cards[first].card ?? sharp),
    }),
    enlarged: first,
  });
  sheets.show({ view: two, enlarged: first });
  await run(60);
  sheets.show({ view: two, enlarged: null });
  at('shrunk mid resolve');
  await quiet();
  at('still');
  sheets.show(null);
  at('going');
  await quiet();
  at('gone');
  sheets.show(null);
  sheets.show({ view: one, enlarged: null });
  sheets.reset();
  at('reset');
  await quiet();
  at('reset still');
  host.remove();
  pin('sheet', log);
});
