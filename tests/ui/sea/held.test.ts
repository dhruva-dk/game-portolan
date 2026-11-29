import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAYER_SHIP } from '../../../src/play/status.ts';
import type { Moment } from '../../../src/play/deed.ts';
import type { Sea } from '../../../src/render/snapshot.ts';
import type { Vec3 } from '../../../src/math/sphere.ts';
import {
  hudded,
  looked,
  unhudded,
  type HudState,
} from '../../../src/ui/sea/hud.ts';
import {
  fingered,
  thumbsOf,
  unfingered,
  type Fingers,
  type FingersEvent,
} from '../../../src/ui/sea/input.ts';
import { unvitalled, vitalled } from '../../../src/ui/sea/vitals.ts';
import {
  portraited,
  read,
  unread,
} from '../../../src/ui/sea/status-readings.ts';
import { beating, flashOf, unflashed, BIG } from '../../../src/ui/sea/flash.ts';
import { figured, hitsShown, unhit } from '../../../src/ui/sea/hits.ts';
import { juiced, unjuiced } from '../../../src/ui/sea/feedback.ts';
import { heldOn, unheld } from '../../../src/ui/sea/territory-map.ts';
import { grounded, unground } from '../../../src/ui/sea/land-map.ts';
import { mapped, unmapped, type Charted } from '../../../src/ui/sea/minimap.ts';
import { settling, unsettled } from '../../../src/ui/sea/fast-forward.ts';
import { sunk, unsunk } from '../../../src/ui/sea/sunk-menu.ts';
import { CELLS } from '../../../src/planet/cells.ts';
import type { Spot } from '../../../src/ui/sea/disc.ts';

const AT: Vec3 = [0, 0, 1];
const VIEW = { w: 800, h: 600, k: 1 };

const status: HudState = {
  at: AT,
  heading: [0, 1, 0],
  facing: [0, 1, 0],
  arriving: 0,
  top: 30,
  hull: 140,
  hullMax: 140,
  shield: 60,
  shieldMax: 100,
  refilling: false,
  gun: null,
  afloat: 20,
  sea: 0.004,
  sunk: false,
  storm: 95.4,
  closing: false,
  final: false,
  eye: { center: [0, 0.6, 0.8], radius: 900 },
  next: { center: [0, 0.6, 0.8], radius: 500 },
  outside: 0,
  cut: false,
  crate: null,
  reticle: null,
  moments: [],
  race: null,
  heals: [null, null, null],
  using: null,
  gust: 0,
  blowing: false,
  bubble: null,
};

const moment = (seq: number, m: object): Moment =>
  ({
    seq,
    time: seq,
    at: AT,
    ship: PLAYER_SHIP,
    seen: null,
    bearing: 0.5,
    meters: 40,
    whence: null,
    ...m,
  }) as Moment;

const spot = (at: Vec3): Spot => ({ at, right: [1, 0, 0], ahead: [0, 1, 0] });

const sea = (seq: number): Sea => ({
  generation: 1,
  owner: Uint8Array.from({ length: CELLS }, (_, i) => (i >> 5) % 3),
  seq,
  changes: [{ seq, time: seq, kind: 'paint', ship: 1, cells: [] }],
  colors: [
    [0.2, 0.4, 0.6],
    [0.8, 0.3, 0.1],
    [0.1, 0.7, 0.2],
  ],
});

test('the fingers: a steering thumb on its side is the stick, any other finger looks, and a read clears what was asked once', () => {
  const go = (f: Fingers, ...es: FingersEvent[]) => es.reduce(fingered, f);
  const down = { side: true, steering: true, reach: 50, w: 800, h: 600 };
  let f = go(unfingered(), { type: 'Down', id: 1, x: 10, y: 590, ...down });
  assert.deepEqual(f.thumb, { id: 1, x: 10, y: 590, cx: 50, cy: 550 });
  f = go(f, { type: 'Down', id: 2, x: 400, y: 300, ...down });
  assert.equal(f.looks.size, 1, 'a second finger looks');
  f = go(f, { type: 'Move', id: 2, x: 410, y: 296, k: 2 });
  assert.deepEqual([f.lookX, f.lookY], [20, -8]);
  f = go(f, { type: 'Move', id: 1, x: 150, y: 550, k: 1 });
  const t = thumbsOf(f, 50);
  assert.deepEqual(t.stick, { x: 1, y: 0, center: [50, 550] });
  assert.equal(t.look.held, true);
  assert.equal(fingered(f, { type: 'Move', id: 9, x: 0, y: 0, k: 1 }), f);
  f = go(
    f,
    { type: 'Heal', slot: 2 },
    { type: 'Gust' },
    { type: 'Fire', down: true },
    { type: 'Fire', down: false }
  );
  assert.deepEqual(
    [thumbsOf(f, 50).heal, thumbsOf(f, 50).gust, thumbsOf(f, 50).fire],
    [2, true, true]
  );
  const r = fingered(f, { type: 'Read' });
  assert.deepEqual(
    [r.lookX, r.lookY, r.healed, r.gusted, r.fired],
    [0, 0, null, false, false]
  );
  assert.equal(
    fingered(r, { type: 'Read' }),
    r,
    'nothing to clear: the same value'
  );
  const keyed = go(
    unfingered(),
    { type: 'Key', code: 'KeyW', down: true },
    { type: 'Key', code: 'KeyD', down: true }
  );
  assert.equal(
    fingered(keyed, { type: 'Key', code: 'KeyW', down: true }),
    keyed
  );
  const s = thumbsOf(keyed, 50).stick!;
  assert.ok(
    Math.abs(s.x - Math.SQRT1_2) < 1e-9 && Math.abs(s.y - Math.SQRT1_2) < 1e-9
  );
  const blurred = fingered(f, { type: 'Blur' });
  assert.deepEqual(
    [blurred.thumb, blurred.looks.size, blurred.keys.size, blurred.holding],
    [null, 0, 0, false]
  );
});

test('the vitals: unchanged is the same value, a blow rolls the figure and counts a loss, a broken shield cracks once', () => {
  const a = vitalled(unvitalled, status, 0);
  assert.equal(vitalled(a, status, 16), a);
  const hit = vitalled(a, { ...status, hull: 100 }, 100);
  assert.equal(hit.hull.lost, a.hull.lost + 1);
  assert.equal(hit.hull.to, 100);
  const later = vitalled(hit, { ...status, hull: 100 }, 5000);
  assert.equal(later.hull.shown, 100, 'rolled to the new figure');
  const broke = vitalled(later, { ...status, hull: 100, shield: 0 }, 5100);
  assert.equal(broke.cracked, later.cracked + 1);
  assert.equal(
    vitalled(broke, { ...status, hull: 100, shield: 0 }, 5116).cracked,
    broke.cracked
  );
});

test('the readings: the clock turns by the second, the sea pops when it grows, a wingman rebuilds and a portrait without one waits', () => {
  const a = read(unread, status, 0);
  assert.equal(a.built, 1);
  assert.equal(read(a, status, 16), a);
  assert.equal(
    read(a, { ...status, storm: 95.1 }, 32).time,
    a.time,
    'same second'
  );
  assert.notEqual(read(a, { ...status, storm: 94.9 }, 32).second, a.second);
  const grown = read(a, { ...status, sea: 0.02 }, 1000);
  assert.equal(grown.pops, a.pops + 1);
  assert.equal(
    read(grown, { ...status, sea: 0.01 }, 2000).pops,
    grown.pops,
    'shrinking pops nothing'
  );
  assert.equal(portraited(a, null), a);
  const p = portraited(a, 7);
  assert.deepEqual([p.portrait, p.built], [7, 2]);
  assert.equal(
    portraited(unread, 7).built,
    0,
    'before the first read it is only remembered'
  );
});

test('the flash: strong lights are capped by how many lit in the last second; the heart beats only while low and shown', () => {
  const flash = { color: '#fff', alpha: 0.9, decay: 0.3 };
  let f = unflashed;
  const alphas: number[] = [];
  for (let i = 0; i < BIG + 2; i++) {
    const { flashing, lit } = flashOf(f, flash, 1, 100 * i);
    f = flashing;
    alphas.push(lit?.alpha ?? 0);
  }
  assert.ok(alphas.at(-1)! < alphas[0], 'capped');
  assert.equal(
    flashOf(f, flash, 1, 10_000).flashing.big.length,
    1,
    'the old ones forgotten'
  );
  assert.equal(flashOf(unflashed, flash, 0, 0).flashing, unflashed);
  assert.equal(
    beating(unflashed, 0.016, 1, true),
    unflashed,
    'full hull: the same value'
  );
  let low = unflashed;
  for (let i = 0; i < 60; i++) low = beating(low, 0.05, 0.1, true);
  assert.notEqual(low.heart, '0');
  let hidden = low;
  for (let i = 0; i < 200; i++) hidden = beating(hidden, 0.05, 0.1, false);
  assert.equal(hidden.heart, '0');
});

test('the hit figures: blows on one ship merge while close together, a hidden view clears once', () => {
  const a = figured(unhit, 3, 20, false, false, 10, 10, 0);
  const b = figured(a.hitting, 3, 15, false, false, 10, 10, 200);
  assert.equal(b.hit?.kind === 'figure' && b.hit.total, 35);
  assert.equal(
    b.hit?.kind === 'figure' && b.hit.replaces,
    a.hit?.kind === 'figure' ? a.hit.id : -1
  );
  const c = figured(b.hitting, 3, 5, false, false, 10, 10, 2000);
  assert.equal(
    c.hit?.kind === 'figure' && c.hit.replaces,
    null,
    'too late to merge'
  );
  assert.equal(figured(unhit, 3, 0, false, false, 0, 0, 0).hitting, unhit);
  const off = hitsShown(c.hitting, false);
  assert.deepEqual(
    [off.figures.length, off.cleared, off.showing],
    [0, 1, false]
  );
  assert.equal(hitsShown(off, false), off);
  assert.equal(hitsShown(unhit, true), unhit);
});

test('the juice: each moment is answered once and only while shown; a frame with none leaves no cues', () => {
  const j = juiced(unjuiced(0), status, true, 16, VIEW, 3);
  assert.equal(j.cues.length, 0);
  const s = { ...status, moments: [moment(1, { kind: 'gust' })] };
  const g = juiced(j, s, true, 32, VIEW, 3);
  assert.deepEqual(
    g.cues.map((c) => c.kind),
    ['lit', 'pop']
  );
  assert.equal(juiced(g, s, true, 48, VIEW, 3).cues.length, 0, 'heard already');
  const hidden = juiced(j, s, false, 32, VIEW, 3);
  assert.deepEqual([hidden.heard, hidden.cues.length], [1, 0]);
});

test('the held sea: looked again only after its interval and when the sea, or the spot, moved', () => {
  const l = spot(AT);
  const a = heldOn(unheld, l, sea(1), 2, 1 / 30, 0.05);
  assert.ok(a.ids);
  const b = heldOn(a, l, sea(1), 2, 1 / 30, 0.05);
  assert.equal(b.ids, a.ids);
  let c = b;
  for (let i = 0; i < 60; i++) c = heldOn(c, l, sea(1), 2, 1 / 30, 0.05);
  assert.equal(c.ids, a.ids, 'nothing changed: not looked again');
  const d = heldOn(c, l, sea(2), 2, 1 / 30, 0.05);
  assert.notEqual(d.ids, a.ids);
});

test('the ground: a far move fills the other plate a few rows a frame and shows it when done', () => {
  const a = grounded(unground, spot(AT));
  assert.deepEqual(
    [a.shown, a.filling, a.work],
    [0, null, { plate: 0, from: 0, to: 264 }]
  );
  const still = grounded(a, spot(AT));
  assert.equal(grounded(still, spot(AT)), still);
  const far = grounded(still, spot([0, 1, 0]));
  assert.deepEqual(
    [far.shown, far.filling, far.work],
    [0, 1, { plate: 1, from: 0, to: 12 }]
  );
  let g = far;
  while (g.filling !== null) g = grounded(g, spot([0, 1, 0]));
  assert.equal(g.shown, 1);
});

test('the minimap: drawn at most thirty times a second and only when what it shows changed', () => {
  const c: Charted = {
    at: AT,
    heading: [0, 1, 0],
    gilt: false,
    calm: status.eye,
    next: status.next,
    sea: undefined,
    own: null,
  };
  const a = mapped(unmapped(0), c, 100, 99, 1);
  assert.notEqual(a, unmapped(0));
  assert.equal(mapped(a, c, 110, 99, 1), a, 'too soon');
  assert.equal(mapped(a, c, 200, 99, 1), a, 'unchanged');
  const turned = mapped(a, { ...c, heading: [1, 0, 0] }, 200, 99, 1);
  assert.notEqual(turned, a);
  assert.equal(turned.rings, a.rings, 'the storm rings kept');
});

test('the hud: a frame looks again, a heal tap asks or refuses, a lift is told once, the hand moves only when it changes', () => {
  const h = unhudded(0, { middle: 99, k: 1 });
  const shown = hudded(h, {
    type: 'Shown',
    s: status,
    sea: undefined,
    own: null,
    covered: false,
    at: 16,
    view: VIEW,
  });
  assert.ok(shown.look);
  assert.equal(shown.look.body, true);
  const again = hudded(shown, {
    type: 'Shown',
    s: status,
    sea: undefined,
    own: null,
    covered: false,
    at: 32,
    view: VIEW,
  });
  assert.equal(again.vitals, shown.vitals);
  assert.equal(again.readings, shown.readings);
  assert.equal(hudded(h, { type: 'Hand', left: false }), h);
  assert.equal(hudded(h, { type: 'Hand', left: true }).lefty, true);
  const healed = hudded(
    hudded(h, {
      type: 'Shown',
      s: { ...status, hull: 50, heals: ['common', null, null] },
      sea: undefined,
      own: null,
      covered: false,
      at: 16,
      view: VIEW,
    }),
    { type: 'HealTap', slot: 0 }
  );
  assert.deepEqual(healed.asked, { slot: 0 });
  const refused = hudded(shown, { type: 'HealTap', slot: 1 });
  assert.deepEqual([refused.asked, refused.refused], [null, { slot: 1 }]);
  const lifted = hudded(h, { type: 'FireLift' });
  assert.notEqual(
    hudded(lifted, { type: 'FireLift' }).lifted,
    lifted.lifted,
    'each lift its own'
  );
  const moved = [
    { type: 'FireDown', x: 0, y: 0 },
    { type: 'FireMove', x: 20, y: 0 },
  ].reduce((a, e) => hudded(a, e as Parameters<typeof hudded>[1]), h);
  assert.deepEqual(moved.drag.moved, [20, 0]);
  const covered = looked(null, status, {
    covered: true,
    watching: false,
    thumbed: false,
    view: VIEW,
  });
  assert.equal(covered.body, false);
  const fading = looked(
    null,
    { ...status, arriving: 0.2 },
    { covered: false, watching: false, thumbed: false, view: VIEW }
  );
  assert.equal(fading.strength, 20);
});

test('the settling card counts the second and the ships, ticks only fewer, spins until settled', () => {
  const a = settling(unsettled, { type: 'Count', storm: 40.2, left: 9 });
  assert.deepEqual([a.second, a.ships, a.fewer], [41, 9, 0]);
  assert.equal(settling(a, { type: 'Count', storm: 40.1, left: 9 }), a);
  const fewer = settling(a, { type: 'Count', storm: 40.1, left: 7 });
  assert.deepEqual([fewer.fewer, fewer.storm], [1, 40.2]);
  assert.equal(
    settling(fewer, { type: 'Count', storm: 40.1, left: 8 }).fewer,
    1,
    'more ticks nothing'
  );
  const shown = settling(a, { type: 'Show', on: true });
  assert.equal(shown.spinning, true);
  assert.equal(
    settling(shown, { type: 'Show', on: false }).spinning,
    true,
    'hiding keeps it turning'
  );
  const done = settling(shown, { type: 'Settled' });
  assert.deepEqual([done.spinning, done.stamps], [false, 1]);
});

test('the sunk menu: every show is told, rising only when it turns', () => {
  const a = sunk(unsunk, { type: 'Show', on: true, watching: false });
  const b = sunk(a, { type: 'Show', on: true, watching: false });
  assert.notEqual(b.asked, a.asked);
  assert.deepEqual([b.on, b.watching], [true, false]);
});
