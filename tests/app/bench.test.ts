import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, tree, type CanvasElement } from '../ui/base/dom.ts';
import { run } from '../ui/base/drive.ts';
import { recordingAudio, type Heard } from './scene.ts';
import { createSettings } from '../../src/app/settings-store.ts';
import { CASCADES } from '../../src/planet/sea/cascades.ts';
import { FREQUENCY, anchors, icosphere } from '../../src/planet/lattice.ts';
import { seedOf } from '../../src/planet/seeds.ts';
import { MEAN, SWING } from '../../src/planet/sky/weather.ts';
import { createWorld } from '../../src/planet/world.ts';
import { KINDS } from '../../src/sim/gun-kinds.ts';
import type { Snapshot } from '../../src/render/snapshot.ts';
import { bench, seaParts } from '../../tools/app/bench.ts';
import type { Stage } from '../../tools/app/plan.ts';

test('the sea bench sails, turns left-handed, says a line, pauses, sinks and settles, the same way each time', async () => {
  const world = createWorld(seedOf('bench'), MEAN, SWING, 16.3);
  const canvas = page.document.createElement('canvas') as CanvasElement;
  page.document.body.append(canvas);
  const stats: boolean[] = [],
    heard: Heard = [];
  const stage: Stage = {
    world,
    name: 'bench',
    start: world.planet.start,
    canvas: canvas as unknown as HTMLElement,
    anchors: anchors(icosphere(FREQUENCY), world.wind, CASCADES[0]),
    ready: Promise.resolve(0),
    stats: (on) => void stats.push(on),
    draw: () => {},
    rig: null,
    gun: KINDS[0],
  };
  const parts = await seaParts(stage);
  const p = bench(
    {
      stage,
      audio: recordingAudio(heard),
      settings: createSettings(localStorage),
    },
    parts
  );
  const scenes: Snapshot[] = [];
  const sail = async (n: number) => {
    for (let i = 0; i < n; i++) {
      scenes.push(p.next(1 / 30));
      await run(33);
    }
  };
  await sail(30);
  p.hand(true);
  p.say('sunk');
  await sail(10);
  p.map();
  await sail(10);
  p.pause();
  await sail(10);
  p.go('sunk');
  await sail(10);
  p.wear({ wear: 1 });
  p.go('over');
  await sail(10);
  const sailed = scenes.map((s) => [
    s.clock,
    s.eye,
    s.ships.map((d) => d.wear),
  ]);
  assert.deepEqual(
    {
      heard,
      stats,
      scenes: fingerprint(JSON.stringify(sailed)),
      page: fingerprint(tree(page.document.body)),
    },
    {
      heard: [],
      stats: [false],
      scenes: '7025c486da9f8bbe',
      page: '1f6d2941c951d5c1',
    }
  );
});
