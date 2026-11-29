import '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animating, fingerprint, tree } from '../base/dom.ts';
import { pinsFor, quiet, run, tap } from '../base/drive.ts';
import { createShip } from '../../../src/ui/lobby/ship.ts';
import type { LobbyCalls } from '../../../src/ui/lobby/calls.ts';
import { apply } from '../../../src/career/apply.ts';
import { shipView } from '../../../src/career/views/ship.ts';
import { rehearsed } from '../../../tools/career/staging.ts';

const pin = pinsFor(import.meta.url);

test('a ship builds a line with a count, focuses it, turns to the next and back, picks and fits a gun, refuses a build, and resets mid-count', async () => {
  const held = { career: rehearsed('test', 1), refusing: false, stop: 0 };
  const said: string[] = [];
  const price = (line: Parameters<typeof shipView>[1]) =>
    shipView(held.career, line);
  const calls: LobbyCalls = {
    send: (command) => {
      if (held.refusing) {
        said.push(`refused ${command.type}`);
        return 'funds';
      }
      const done = apply(held.career, command);
      said.push(`${command.type} ${done.ok ? 'ok' : done.reason}`);
      if (!done.ok) return done.reason;
      held.career = done.state;
      return null;
    },
    open: (name) => said.push(`open ${name}`),
    close: () => undefined,
    enlarge: () => undefined,
    stop: (i) => {
      said.push(`stop ${i}`);
      held.stop = i;
    },
    replay: () => undefined,
    scene: {
      wear: () => undefined,
      planet: () => undefined,
      jolt: (j) => said.push(`jolt ${j}`),
    },
    chart: () => null,
    marks: () => null,
  };
  const ship = createShip(calls);
  ship.el.hidden = false;
  const log: string[] = [];
  const shown = () => ship.show(held.stop, price);
  const at = (label: string) =>
    log.push(
      `${label} | ${fingerprint(tree(ship.el))} | moving ${animating(ship.el).length} | ${said.splice(0).join(',')}`
    );
  const pressed = async (id: string) => {
    await tap(id);
    shown();
    at(id);
    await run(150);
    at(`${id} on`);
    await quiet();
    at(`${id} settled`);
  };
  ship.open(0);
  assert.equal(shown().line, 'sails');
  at('built');
  await quiet();
  at('settled');
  await pressed('build-0');
  await pressed('focus');
  await pressed('next-stop');
  await pressed('prev-stop');
  await pressed('stop-6');
  await pressed('fit-0-1');
  await pressed('build-0');
  await pressed('kind-1');
  held.refusing = true;
  await pressed('build-1');
  await pressed('kind-2');
  held.refusing = false;
  await pressed('paint');
  await tap('build-1');
  shown();
  await run(100);
  at('mid-count');
  ship.reset();
  at('reset');
  await run(1000);
  at('reset on');
  held.stop = 2;
  ship.open(2);
  shown();
  await quiet();
  at('reopened');
  ship.reset();
  ship.el.remove();
  pin('ship', log);
});
