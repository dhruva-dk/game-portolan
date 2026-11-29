import '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animating, fingerprint, tree } from '../base/dom.ts';
import { pinsFor, run } from '../base/drive.ts';
import {
  bandsOf,
  createPlanet,
  planeted,
  unplaneted,
} from '../../../src/ui/lobby/planet.ts';
import { MOTION } from '../../../src/ui/base/tokens.ts';
import type { LobbyCalls } from '../../../src/ui/lobby/calls.ts';
import type { PlanetMarks } from '../../../src/play/chart.ts';
import type { PlanetView } from '../../../src/career/views/planet.ts';
import type { Eye } from '../../../src/render/snapshot.ts';
import { R, normalize } from '../../../src/math/sphere.ts';

const pin = pinsFor(import.meta.url);

const MARKS: PlanetMarks = {
  places: [normalize([0.1, 0.2, 0.97]), normalize([0.16, 0.12, 0.98])],
  storm: { center: normalize([0.12, 0.16, 0.98]), radius: 0.2 },
};
const GROUND: Eye = {
  kind: 'air',
  position: [0, 40, R + 60],
  orientation: [0, 0, 0, 1],
  fov: 50,
};
const VIEW: PlanetView = {
  name: 'Tethys',
  storm: 3,
  heals: 2,
  stars: 5,
  livery: { dye: 2, pattern: 1 },
};

test('a planet rises, aims at its marks, slips its card in, inks its weather, renames, falls back to the ground, finishes, and closes from every phase', async () => {
  const said: string[] = [];
  const held: { marks: PlanetMarks | null } = { marks: MARKS };
  const calls: LobbyCalls = {
    send: () => null,
    open: () => undefined,
    close: () => undefined,
    enlarge: () => undefined,
    stop: () => undefined,
    replay: () => undefined,
    scene: {
      wear: () => undefined,
      planet: (on) => void said.push(`planet ${on}`),
      jolt: () => undefined,
    },
    chart: () => null,
    marks: () => held.marks,
  };
  const planet = createPlanet(calls);
  const canvas = planet.el.querySelector('canvas') as unknown as {
    toDataURL(): string;
  };
  const log: string[] = [];
  const eyes: string[] = [];
  const at = (label: string) =>
    log.push(
      `${label} | hidden ${planet.el.hidden} | ${fingerprint(tree(planet.el))} | ink ${fingerprint(canvas.toDataURL())} | eyes ${fingerprint(eyes.splice(0).join(';'))} | moving ${animating(planet.el).length} | ${said.splice(0).join(',')}`
    );
  const eyed = (e: Eye | null) =>
    e === null
      ? 'null'
      : JSON.stringify(e, (_, v: unknown) =>
          typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v
        );
  const frames = async (n: number, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) {
      eyes.push(eyed(planet.step(dt, GROUND)));
      await run(Math.round(dt * 1000));
    }
  };
  at('made');
  eyes.push(eyed(planet.step(1 / 60, GROUND)));
  planet.show(VIEW);
  at('shut and shown');
  planet.open();
  at('opened');
  await frames(20);
  at('rising');
  await frames(60);
  at('card in');
  await frames(40);
  at('risen');
  await frames(30);
  at('inking');
  planet.show(VIEW);
  at('same view');
  planet.show({ ...VIEW, name: 'Rhea', storm: 4 });
  at('renamed');
  await frames(10);
  planet.close(() => said.push('landed'));
  at('closing');
  await frames(30);
  at('falling');
  await frames(40);
  at('fallen');
  planet.finish();
  at('finished while shut');
  planet.close(() => said.push('closed while shut'));
  at('closed while shut');
  held.marks = null;
  planet.open();
  await frames(10);
  at('rising without marks');
  planet.close(() => said.push('closed before card'));
  await frames(5);
  at('falling before card');
  await run(1200);
  at('card never came');
  planet.finish();
  at('finished while falling');
  held.marks = MARKS;
  planet.open();
  planet.open();
  at('opened twice');
  await frames(130);
  at('risen again');
  await frames(4, 0.5);
  at('long frames');
  planet.close(() => said.push('landed again'));
  await frames(80);
  at('landed again');
  assert.equal(planet.step(1 / 60, GROUND), null);
  planet.el.remove();
  pin('planet', log);
});

test('a planet rises over frames, aims once at its marks, slips its card in only while shown, keeps its rings, falls and lands its close once', () => {
  const marks: PlanetMarks = {
    places: [
      [0, 0, 1],
      [0, 0.1, 0.99],
    ],
    storm: { center: [0, 0.05, 1], radius: 0.2 },
  };
  const ground: Eye = {
    kind: 'air',
    position: [0, 0, 2],
    orientation: [0, 0, 0, 1],
    fov: 50,
  };
  const view = { name: 'Tethys' } as PlanetView;
  const shown = planeted(unplaneted, { type: 'Show', view });
  assert.equal(shown.slips, 0);
  assert.equal(planeted(shown, { type: 'Step', dt: 1, ground, marks }), shown);
  const open = planeted(shown, { type: 'Open', at: 100 });
  assert.deepEqual(
    [open.phase, open.waits],
    ['rising', { 'planet card': 100 + MOTION.planet.slip }]
  );
  const rising = planeted(open, { type: 'Step', dt: 0.1, ground, marks });
  assert.deepEqual(
    [rising.aimed, rising.t, rising.clock],
    [true, 100 / MOTION.planet.rise, 0.1]
  );
  const again = planeted(rising, { type: 'Step', dt: 0.1, ground, marks });
  assert.equal(again.aim, rising.aim);
  const card = planeted(again, { type: 'Woke', name: 'planet card', at: 0 });
  assert.deepEqual([card.cards, card.waits], [1, {}]);
  const risen = planeted(card, { type: 'Step', dt: 5, ground, marks });
  assert.deepEqual([risen.phase, risen.t, risen.arrivals], ['open', 1, 1]);
  assert.equal(risen.rings.length, bandsOf(marks.storm).length);
  const kept = planeted(risen, { type: 'Step', dt: 0.1, ground, marks });
  assert.equal(kept.rings, risen.rings);
  assert.equal(
    planeted(kept, { type: 'Show', view: { ...view, name: 'Rhea' } }).slips,
    1
  );
  const said: string[] = [];
  const falling = planeted(kept, {
    type: 'Close',
    done: () => said.push('landed'),
  });
  assert.deepEqual([falling.phase, falling.closed?.from], ['falling', 'open']);
  assert.equal(
    planeted(falling, { type: 'Woke', name: 'planet card', at: 0 }).cards,
    kept.cards
  );
  const shut = planeted(falling, { type: 'Step', dt: 5, ground, marks });
  assert.deepEqual([shut.phase, shut.shuts, shut.landing], ['shut', 1, null]);
  falling.landing?.();
  assert.deepEqual(said, ['landed']);
  const finished = planeted(falling, { type: 'Finish' });
  assert.deepEqual([finished.phase, finished.t], ['shut', 0]);
  assert.equal(planeted(finished, { type: 'Finish' }), finished);
  const blind = planeted(open, { type: 'Step', dt: 0.1, ground, marks: null });
  assert.deepEqual([blind.aimed, blind.aim?.at], [false, [0, 0, 1]]);
});
