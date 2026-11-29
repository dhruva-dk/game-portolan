import '../base/installed.ts';
import { test } from 'node:test';
import {
  animating,
  canvasCalls,
  fingerprint,
  pointer,
  tree,
  type FakeAnimation,
} from '../base/dom.ts';
import { frame, pinsFor, press, run, tapped } from '../base/drive.ts';
import { uiLayer } from '../../../src/ui/base/page.ts';
import { createHud, type HudState } from '../../../src/ui/sea/hud.ts';
import { ringOf } from '../../../src/ui/globe/storm-rings.ts';
import { CELLS } from '../../../src/planet/cells.ts';
import type { Moment } from '../../../src/play/deed.ts';
import type { Sea } from '../../../src/render/snapshot.ts';
import type { Vec3 } from '../../../src/math/sphere.ts';

const pin = pinsFor(import.meta.url);

const AT: Vec3 = [0, 0, 1];

const start: HudState = {
  at: AT,
  heading: [0, 1, 0],
  facing: [0, 1, 0],
  arriving: 0.3,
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

const owner = Uint8Array.from({ length: CELLS }, (_, i) => (i >> 5) % 3);
const sea = (seq: number): Sea => ({
  generation: 1,
  owner,
  seq,
  changes: [{ seq, time: seq, kind: 'paint', ship: 1, cells: [] }],
  colors: [
    [0.2, 0.4, 0.6],
    [0.8, 0.3, 0.1],
    [0.1, 0.7, 0.2],
  ],
});

let seq = 0;
const moment = (m: object): Moment =>
  ({
    seq: ++seq,
    time: seq,
    at: AT,
    ship: 0,
    seen: null,
    bearing: 0.5,
    meters: 40,
    whence: null,
    ...m,
  }) as Moment;

function made() {
  const layer = uiLayer();
  const acts: string[] = [];
  const hud = createHud(
    layer,
    {
      coasts: [
        {
          center: [0, 0.03, 1],
          reach: 120,
          ring: [...ringOf([], [0, 0.03, 1], 100, 24)],
        },
      ],
      ground: { height: (p) => Math.sin(p[0] * 400) * 20 - 4, top: 30 },
    },
    {
      heal: (slot) => acts.push(`heal ${slot}`),
      gust: () => acts.push('gust'),
      map: () => acts.push('map'),
      fire: (down) => acts.push(`fire ${down}`),
      aim: (dx, dy, held) => acts.push(`aim ${dx},${dy} ${held}`),
      pause: () => acts.push('pause'),
    }
  );
  hud.root.hidden = false;
  const told = new WeakSet<FakeAnimation>();
  const canvases = () =>
    (hud.root as unknown as Element).querySelectorAll('canvas');
  const from = new Map<unknown, number>();
  const seen = (label: string) => {
    const fresh = animating(hud.root).filter((a) => !told.has(a));
    for (const a of fresh) told.add(a);
    const moved = fresh.map(
      (a) =>
        `${(a.effect.target as unknown as HTMLElement).tagName}.${(a.effect.target as unknown as HTMLElement).getAttribute('class') ?? ''} ${JSON.stringify(a.effect.frames)} ${JSON.stringify(a.effect.timing)}`
    );
    const drawn = Array.from(canvases(), (c) => {
      const calls = canvasCalls(c),
        was = from.get(c) ?? 0;
      from.set(c, calls.length);
      return fingerprint(JSON.stringify(calls.slice(was)));
    });
    const said = acts.splice(0).join(',');
    return `${label} | ${fingerprint(tree(hud.root))} | moved ${fresh.length} ${fresh.length ? fingerprint(moved.join('\n')) : ''} | drawn ${drawn.join(',')} | ${said}`;
  };
  return { layer, hud, seen };
}

test('the hud draws what it is shown frame by frame: arriving, vitals, readings, gust, gun, reticle, crate, heals, rim and map', async () => {
  const { hud, seen } = made();
  const log: string[] = [];
  let s: HudState = start;
  const show = async (
    label: string,
    over: Partial<HudState>,
    n = 1,
    o: { sea?: Sea; own?: number | null; covered?: boolean } = {}
  ) => {
    s = { ...s, ...over };
    for (let i = 0; i < n; i++) {
      hud.update(s, o.sea, o.own, o.covered);
      await frame();
      if (n < 4 || i === n - 1 || i % 4 === 0) log.push(seen(`${label} ${i}`));
    }
  };
  await show('arriving', {}, 1);
  for (const a of [0.2, 0.1, 0.05, 0])
    await show(`arriving ${a}`, { arriving: a }, 1);
  await show('rested', {}, 3, { sea: sea(1), own: 0 });
  await show('hull lost', { hull: 100 }, 6, { sea: sea(1), own: 0 });
  await show('hull lost again', { hull: 90 }, 3, { sea: sea(1), own: 0 });
  await show('hull mended', { hull: 120 }, 3, { sea: sea(1), own: 0 });
  await show('shield broken', { shield: 0 }, 2, { sea: sea(2), own: 0 });
  await show('refilling', { refilling: true, shield: 10 }, 2);
  await show('low hull', { hull: 30, refilling: false }, 6);
  await show('storm near', { storm: 28.2 }, 2);
  await show('storm closing', { storm: 27.1, closing: true }, 2);
  await show('sea gained', { sea: 0.012 }, 2);
  await show('sea gained again', { sea: 0.013 }, 2);
  await run(1000);
  await show('sea gained later', { sea: 0.25 }, 2);
  await show('afloat', { afloat: 17 }, 1);
  const mate = (hull: number) => ({
    team: 0,
    place: 3,
    of: 20,
    mates: [{ id: 4, hull, hullMax: 140, shield: 0, shieldMax: 100, place: 5 }],
  });
  await show('wingman', { race: mate(140) }, 2);
  hud.wingman(7);
  await show('wingman portrait', {}, 1);
  await show(
    'wingman struck',
    {
      race: mate(70),
      moments: [
        moment({
          kind: 'struck',
          ship: 4,
          by: 2,
          shield: 0,
          hull: 70,
          broke: false,
          ram: false,
        }),
      ],
    },
    2
  );
  await show('wingman sunk', { race: mate(0) }, 2);
  for (const g of [0.1, 0.3, 0.5, 0.8, 1])
    await show(`gust ${g}`, { gust: g }, 1);
  await show('blowing', { blowing: true, gust: 0.6 }, 2);
  await show('calm', { blowing: false, gust: 0.2 }, 2);
  await show('ready again', { gust: 0.9 }, 2);
  const gun = (o: Partial<NonNullable<HudState['gun']>>) => ({
    kind: 'cannon' as const,
    rounds: 3,
    ready: 1,
    charge: null,
    locked: false,
    ...o,
  });
  await show('armed', { gun: gun({}) }, 2);
  for (const r of [0, 0.2, 0.5, 0.97, 1])
    await show(`reload ${r}`, { gun: gun({ ready: r, rounds: 2 }) }, 1);
  for (const c of [0, 0.4, 1])
    await show(`charge ${c}`, { gun: gun({ charge: c, kind: 'mortar' }) }, 1);
  await show('out of rounds', { gun: gun({ rounds: 0 }) }, 1);
  const reticle = (o: Partial<NonNullable<HudState['reticle']>>) => ({
    fall: null,
    reach: true,
    spread: 12,
    lob: false,
    ...o,
  });
  await show('reticle free', { gun: gun({}), reticle: reticle({}) }, 2);
  await show('reticle short', { reticle: reticle({ reach: false }) }, 1);
  await show(
    'reticle locked',
    { gun: gun({ locked: true }), reticle: reticle({ spread: 80 }) },
    1
  );
  await show(
    'reticle winding',
    { gun: gun({ charge: 0.5 }), reticle: reticle({}) },
    1
  );
  await show(
    'reticle reloading',
    { gun: gun({ ready: 0.3 }), reticle: reticle({}) },
    1
  );
  await show(
    'fall near',
    { gun: gun({}), reticle: reticle({ fall: { x: 592, y: 412 } }) },
    1
  );
  await show(
    'fall away',
    { reticle: reticle({ fall: { x: 700, y: 300 } }) },
    1
  );
  await show(
    'fall moved',
    { reticle: reticle({ fall: { x: 702.34, y: 301.11 } }) },
    1
  );
  await show(
    'fall lob',
    { reticle: reticle({ fall: { x: 702.34, y: 301.11 }, lob: true }) },
    1
  );
  await show('unarmed', { gun: null, reticle: null }, 1);
  await show('crate', { crate: { x: 300.4, y: 700.6 } }, 1);
  await show('crate moved', { crate: { x: 310.2, y: 200.1 } }, 1);
  await show('crate gone', { crate: null }, 1);
  await show('heals', { heals: ['common', null, 'epic'] }, 1);
  for (const d of [0, 0.3, 0.6, 1])
    await show(`using ${d}`, { using: { slot: 2, done: d } }, 1);
  await show('used', { using: null, heals: ['common', null, null] }, 1);
  await show('outside', { outside: 30 }, 1);
  await show('far outside', { outside: 200 }, 1);
  await show('inside', { outside: 0 }, 1);
  await show('steer bubble', { bubble: 'sea.steer' }, 1);
  hud.thumbed(true);
  await show('thumbed', {}, 1);
  hud.thumbed(false);
  hud.hand(true);
  await show('left handed', {}, 1);
  hud.hand(false);
  hud.watch(true);
  await show('watching', { outside: 40, crate: { x: 30, y: 40 } }, 2, {
    sea: sea(3),
    own: 1,
  });
  hud.watch(false);
  await show('playing again', { outside: 0, crate: null }, 2, {
    sea: sea(3),
    own: 1,
  });
  await show('covered', {}, 1, { covered: true });
  await show('uncovered', {}, 1);
  await show('moved', { at: [0, 0.01, 0.99995], heading: [1, 0, 0] }, 2, {
    sea: sea(3),
    own: 1,
  });
  await run(400);
  await show('moved on', { at: [0, 0.2, 0.98], heading: [0, 1, 0] }, 6, {
    sea: sea(4),
    own: 1,
  });
  await show('no storm', { eye: { center: AT, radius: 1e9 }, next: null }, 2, {
    sea: sea(4),
    own: 1,
  });
  hud.root.remove();
  pin('frames', log);
});

test('the hud answers moments with flashes, marks, figures and pops while shown, and drops them while not', async () => {
  const { hud, seen } = made();
  const log: string[] = [];
  let s: HudState = { ...start, arriving: 0, heals: ['rare', null, null] };
  const show = async (label: string, over: Partial<HudState>, n = 1) => {
    s = { ...s, ...over };
    for (let i = 0; i < n; i++) {
      hud.update(s);
      await frame();
      log.push(seen(`${label} ${i}`));
      s = { ...s, moments: [] };
    }
  };
  await show('rest', {}, 2);
  await show('fired', { moments: [moment({ kind: 'fired', gun: 'cannon' })] });
  await show('fired soon after', {
    moments: [moment({ kind: 'fired', gun: 'cannon' })],
  });
  await run(300);
  await show('fired later', {
    moments: [moment({ kind: 'fired', gun: 'cannon' })],
  });
  const struck = (o: object) =>
    moment({
      kind: 'struck',
      shield: 0,
      hull: 0,
      broke: false,
      ram: false,
      ...o,
    });
  await show('dealt hull', {
    moments: [struck({ ship: 3, by: 0, hull: 20, seen: { x: 400, y: 300 } })],
  });
  await show('dealt again', {
    moments: [struck({ ship: 3, by: 0, hull: 30, seen: { x: 410, y: 300 } })],
  });
  await show('dealt shield', {
    moments: [struck({ ship: 5, by: 0, shield: 12, seen: { x: 200, y: 200 } })],
  });
  await show('dealt break', {
    moments: [struck({ ship: 5, by: 0, shield: 40, broke: true })],
  });
  await show('taken hull', {
    moments: [struck({ ship: 0, by: 3, hull: 25, whence: 1.2 })],
  });
  await show('taken shield', {
    moments: [struck({ ship: 0, by: 3, shield: 25 })],
  });
  await show('taken break', {
    moments: [struck({ ship: 0, by: 3, shield: 30, broke: true, whence: -2 })],
  });
  await show('sank', {
    moments: [
      moment({ kind: 'sank', ship: 6, by: 0, seen: { x: 500, y: 500 } }),
    ],
  });
  await show('took', {
    moments: [
      moment({
        kind: 'took',
        heal: 'legendary',
        slot: 1,
        seen: { x: 100, y: 600 },
      }),
    ],
    heals: ['rare', 'legendary', null],
  });
  await run(1000);
  await show('took settled', {});
  await show('using', { using: { slot: 0, done: 0.5 } });
  await show('mended', {
    moments: [moment({ kind: 'mended', heal: 'rare' })],
    using: null,
  });
  await show('gust', { moments: [moment({ kind: 'gust' })] });
  await run(1500);
  await show('settled', {});
  hud.watch(true);
  await show(
    'watching struck',
    {
      moments: [struck({ ship: 3, by: 0, hull: 20, seen: { x: 400, y: 300 } })],
    },
    2
  );
  hud.watch(false);
  await show('shown again', {}, 2);
  await show('low hull beats', { hull: 20 }, 1);
  for (let i = 0; i < 8; i++) {
    await run(100);
    await show(`beat ${i}`, {});
  }
  await show('sunk', { hull: 0, sunk: true }, 2);
  await run(3000);
  await show('quiet', {}, 1);
  hud.root.remove();
  pin('moments', log);
});

test('the hud takes taps, holds and drags, and points its anchors', async () => {
  const { hud, seen } = made();
  const log: string[] = [];
  const s: HudState = {
    ...start,
    arriving: 0,
    gun: { kind: 'cannon', rounds: 3, ready: 1, charge: null, locked: false },
    reticle: { fall: null, reach: true, spread: 12, lob: false },
  };
  hud.update(s);
  await frame();
  const anchors = () =>
    [
      'stick',
      'fire',
      'gust',
      'heal',
      'storm',
      'afloat',
      'sea',
      'wingman',
      'vitals',
      'shield',
      'map',
      'reticle',
      'crate',
      'pause',
      'nothing',
    ]
      .map((at) => {
        const a = hud.anchor(at);
        if (!a) return `${at} -`;
        const el = a.el as HTMLElement;
        return `${at} ${el.tagName}#${el.id}.${el.getAttribute('class') ?? ''}[${el.getAttribute('data-tap') ?? ''}] ${a.side} ${'aim' in a ? a.aim : ''}`;
      })
      .join('; ');
  log.push(`anchors ${anchors()}`);
  hud.hand(true);
  hud.update({ ...s, heals: [null, 'epic', null], crate: { x: 500, y: 700 } });
  await frame();
  log.push(`left anchors ${anchors()}`);
  hud.update({ ...s, heals: [null, 'epic', null], crate: { x: 500, y: 100 } });
  await frame();
  log.push(`crate up ${anchors()}`);
  hud.hand(false);
  await press(tapped('heal-1'));
  log.push(seen('empty slot'));
  await run(600);
  hud.update({ ...s, heals: [null, 'epic', null], hull: 100 });
  await frame();
  await press(tapped('heal-2'));
  log.push(seen('full slot'));
  hud.update({
    ...s,
    heals: [null, 'epic', null],
    using: { slot: 1, done: 0.2 },
  });
  await frame();
  await press(tapped('heal-2'));
  log.push(seen('busy slot'));
  hud.update({ ...s, heals: [null, 'epic', null], hull: 140, hullMax: 140 });
  await frame();
  await press(hud.anchor('gust')!.el as unknown as Parameters<typeof press>[0]);
  log.push(seen('gust'));
  await press(hud.anchor('map')!.el as unknown as Parameters<typeof press>[0]);
  log.push(seen('map'));
  await press(tapped('pause'));
  log.push(seen('pause'));
  await press(tapped('fire'), { hold: 200 });
  log.push(seen('fire held'));
  const fire = tapped('fire');
  pointer(fire, 'pointerdown', { pointerId: 40, clientX: 100, clientY: 100 });
  for (const [x, y] of [
    [103, 101],
    [106, 100],
    [112, 100],
    [130, 104],
    [131, 104],
    [140, 120],
  ])
    pointer(fire, 'pointermove', { pointerId: 40, clientX: x, clientY: y });
  pointer(fire, 'pointerup', { pointerId: 40, clientX: 140, clientY: 120 });
  pointer(fire, 'pointermove', { pointerId: 40, clientX: 150, clientY: 130 });
  await frame();
  log.push(seen('fire dragged'));
  pointer(fire, 'pointerdown', { pointerId: 41, clientX: 10, clientY: 10 });
  pointer(fire, 'pointermove', { pointerId: 41, clientX: 30, clientY: 10 });
  pointer(fire, 'pointercancel', { pointerId: 41, clientX: 30, clientY: 10 });
  await frame();
  log.push(seen('fire cancelled'));
  hud.root.remove();
  pin('acts', log);
});
