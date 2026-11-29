import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../../src/career/apply.ts';
import { seatHolder, seatStat } from '../../src/career/people.ts';
import {
  buildCost,
  designGain,
  fitCost,
  focusedRate,
  unfocusedRate,
} from '../../src/career/rules/development.ts';
import {
  LINES,
  type CareerState,
  type Part,
  type Team,
} from '../../src/career/state.ts';
import { updateShip, updateTeam } from '../../src/career/change.ts';
import { BUILD, REPAINT } from '../../src/career/tuning.ts';
import { KINDS, type GunKind } from '../../src/sim/gun-kinds.ts';
import { paintView } from '../../src/career/views/paint.ts';
import { shipView } from '../../src/career/views/ship.ts';
import { rehearsed } from '../../tools/career/staging.ts';

const YOURS = 0;
const FRESH = rehearsed('ship', 0);
const MID = rehearsed('views', 14);

const yours = (state: CareerState, change: (team: Team) => Team) =>
  updateTeam(state, YOURS, change);

const levels = (
  state: CareerState,
  design: Partial<Record<Part, number>>,
  fitted = 5
) =>
  yours(state, (t) => ({
    ...t,
    design: { ...t.design, ...design },
    ships: updateShip(
      updateShip(t.ships, 0, (s) => ({
        ...s,
        fitted: {
          ...s.fitted,
          ...Object.fromEntries(Object.keys(design).map((k) => [k, fitted])),
        },
      })),
      1,
      (s) => s
    ),
  }));

const rich = (state: CareerState, balance = 1_000_000) =>
  yours(state, (t) => ({ ...t, balance }));

const thrift = (state: CareerState) =>
  seatStat(state, YOURS, 'mechanic', 'thrift');

test('a new career: seven stops, every level at 5, Build faint with a tick, the stand-in on the second ship', () => {
  const view = shipView(FRESH, 'sails');
  assert.deepEqual(
    view.stops.map((s) => s.line),
    LINES
  );
  assert.equal(view.stop, 0);
  assert.equal(view.design, 5);
  assert.deepEqual(view.scale, { least: 0, most: 100 });
  assert.deepEqual(
    view.rows.map((r) => r.sailor.who),
    ['you', 'standIn']
  );
  for (const row of view.rows) {
    assert.equal(row.fitted, 5);
    assert.deepEqual(row.build, {
      fit: null,
      cost: 0,
      to: 5,
      down: false,
      faint: true,
      why: 'same',
    });
    assert.equal(row.fits, null);
  }
  assert.equal(view.kinds, null);
  assert.equal(view.designer, null);
  assert.deepEqual(view.focus, { on: false, gain: 0, faint: true });
  assert.equal(shipView(FRESH, 'gun').stop, 6);
});

test('Build costs the build cost and takes the ship to the design; Build is faint for funds when short', () => {
  const state = rich(levels(FRESH, { hull: 40 }));
  const row = shipView(state, 'hull').rows[0];
  assert.equal(row.build.cost, buildCost(40, 5, thrift(state)));
  assert.equal(row.build.cost, 647);
  assert.equal(row.build.to, 40);
  assert.equal(row.build.faint, false);
  assert.equal(row.build.why, null);
  const short = yours(state, (t) => ({ ...t, balance: row.build.cost - 1 }));
  const faint = shipView(short, 'hull').rows[0].build;
  assert.equal(faint.faint, true);
  assert.equal(faint.why, 'funds');
  assert.equal(faint.cost, row.build.cost);
  const exact = yours(state, (t) => ({ ...t, balance: row.build.cost }));
  assert.equal(shipView(exact, 'hull').rows[0].build.faint, false);
});

test('at the cap of 100 a level shows 100, and the second ship builds up to it on its own', () => {
  const capped = rich(levels(FRESH, { keel: 100 }, 100));
  const view = shipView(capped, 'keel');
  assert.equal(view.design, 100);
  assert.equal(view.rows[0].fitted, 100);
  assert.equal(view.rows[0].build.why, 'same');
  assert.equal(view.rows[1].fitted, 5);
  assert.equal(view.rows[1].build.to, 100);
  assert.equal(view.rows[1].build.faint, false);
  const built = apply(capped, {
    type: 'Build',
    team: YOURS,
    slot: 1,
    line: 'keel',
  });
  assert.ok(built.ok);
  if (built.ok) {
    const after = shipView(built.state, 'keel');
    assert.equal(after.rows[1].fitted, 100);
    assert.equal(after.rows[1].build.why, 'same');
  }
});

test('a fractional gap builds to the design, and levels show to one decimal', () => {
  const state = rich(
    yours(FRESH, (t) => ({ ...t, design: { ...t.design, rudder: 5.44 } }))
  );
  const view = shipView(state, 'rudder');
  assert.equal(view.design, 5.4);
  assert.equal(view.rows[0].fitted, 5);
  assert.equal(view.rows[0].build.to, 5.4);
  assert.equal(view.rows[0].build.faint, false);
});

test('Focus: the growth running now to one decimal, the unfocused rate when off and the focused rate when on, faint with no designer', () => {
  assert.ok(seatHolder(MID, YOURS, 'designer'));
  const line = 'rigging';
  const skill = seatStat(MID, YOURS, 'designer', line) ?? 0;
  const tenth = (n: number) => Math.round(n * 10) / 10;
  const view = shipView(MID, line);
  assert.equal(view.focus.on, false);
  assert.equal(view.focus.gain, tenth(designGain(skill, unfocusedRate())));
  assert.equal(view.focus.faint, false);
  assert.equal(view.designer, seatHolder(MID, YOURS, 'designer')?.portrait);
  const focused = apply(MID, {
    type: 'SetFocus',
    team: YOURS,
    focus: { line },
  });
  assert.ok(focused.ok);
  if (!focused.ok) return;
  const on = shipView(focused.state, line);
  assert.equal(on.focus.on, true);
  assert.equal(on.focus.gain, tenth(designGain(skill, focusedRate())));
  assert.ok(on.focus.gain > view.focus.gain);
  assert.deepEqual(
    on.stops.filter((s) => s.focused).map((s) => s.line),
    [line]
  );
  assert.equal(shipView(focused.state, 'hull').focus.on, false);
});

const gunned = (
  state: CareerState,
  guns: Partial<Record<GunKind, number>>,
  fitted: number
) =>
  yours(state, (t) => ({
    ...t,
    design: { ...t.design, guns: { ...t.design.guns, ...guns } },
    ships: updateShip(t.ships, 0, (s) => ({
      ...s,
      fitted: { ...s.fitted, gun: fitted },
    })),
  }));

test('the gun stop: all five kinds with their design levels, the head on the pick, and the pick moves', () => {
  const state = gunned(FRESH, { cannon: 12.34, mortar: 30 }, 5);
  const view = shipView(state, 'gun');
  assert.equal(view.pick, 'cannon');
  assert.equal(view.design, 12.3);
  assert.deepEqual(view.kinds, [
    { kind: 'cannon', design: 12.3 },
    { kind: 'scatter', design: 5 },
    { kind: 'repeater', design: 5 },
    { kind: 'harpoon', design: 5 },
    { kind: 'mortar', design: 30 },
  ]);
  const picked = apply(state, { type: 'PickGun', team: YOURS, kind: 'mortar' });
  assert.ok(picked.ok);
  if (!picked.ok) return;
  const moved = shipView(picked.state, 'gun');
  assert.equal(moved.pick, 'mortar');
  assert.equal(moved.design, 30);
  assert.deepEqual(moved.kinds, view.kinds);
  assert.equal(moved.rows[0].build.to, 12.3);
});

test('the gun stop: every ship lists all five kinds, priced from 5 at least 200, with a downgrade marked', () => {
  const state = rich(
    gunned(FRESH, { cannon: 40, scatter: 12, mortar: 30 }, 40)
  );
  const row = shipView(state, 'gun').rows[0];
  assert.deepEqual(
    row.fits?.map((f) => [f.kind, f.fitted]),
    KINDS.map((kind) => [kind, kind === 'cannon'])
  );
  assert.equal(row.fits?.[0].build, row.build);
  assert.equal(row.build.why, 'same');
  const fit = (kind: GunKind) => row.fits?.find((f) => f.kind === kind)?.build;
  assert.deepEqual(fit('mortar'), {
    fit: 'mortar',
    cost: fitCost(30, thrift(state)),
    to: 30,
    down: true,
    faint: false,
    why: null,
  });
  assert.equal(fit('scatter')?.cost, BUILD.leastFit);
  assert.equal(fit('scatter')?.to, 12);
  assert.equal(fit('scatter')?.down, true);
  const low = shipView(gunned(state, {}, 5), 'gun').rows[0];
  assert.equal(low.fits?.find((f) => f.kind === 'mortar')?.build.down, false);
  assert.equal(low.fits?.find((f) => f.kind === 'harpoon')?.build.down, false);
  const poor = yours(state, (t) => ({ ...t, balance: BUILD.leastFit - 1 }));
  assert.equal(
    shipView(poor, 'gun').rows[0].fits?.find((f) => f.kind === 'scatter')?.build
      .why,
    'funds'
  );
});

test('the gun stop: Build tops the ship up to its own kind, not the pick', () => {
  const state = rich(
    yours(gunned(FRESH, { cannon: 20, mortar: 60 }, 5), (t) => ({
      ...t,
      pick: 'mortar',
    }))
  );
  const row = shipView(state, 'gun').rows[0];
  assert.equal(row.build.to, 20);
  assert.equal(row.build.cost, buildCost(20, 5, thrift(state)));
});

test('the gun stop: Focus doubles the pick', () => {
  const skill = seatStat(MID, YOURS, 'designer', 'gun') ?? 0;
  const tenth = (n: number) => Math.round(n * 10) / 10;
  const off = shipView(MID, 'gun');
  assert.equal(off.focus.gain, tenth(designGain(skill, unfocusedRate())));
  const on = apply(MID, {
    type: 'SetFocus',
    team: YOURS,
    focus: { line: 'gun' },
  });
  assert.ok(on.ok);
  if (!on.ok) return;
  assert.equal(
    shipView(on.state, 'gun').focus.gain,
    tenth(designGain(skill, focusedRate()))
  );
});

test('the second ship is sailed by your driver once one is seated', () => {
  const driver = seatHolder(MID, YOURS, 'driver');
  const view = shipView(MID, 'sails');
  assert.deepEqual(
    view.rows[1].sailor,
    driver === null
      ? { who: 'standIn' }
      : { who: 'driver', portrait: driver.portrait }
  );
  assert.ok(driver);
});

test('paint: your own livery is chosen and Repaint is faint until something changes', () => {
  const team = MID.teams[YOURS];
  const view = paintView(MID);
  assert.deepEqual(view.livery, team.livery);
  assert.equal(view.emblem, team.emblem);
  assert.equal(view.changed, false);
  assert.equal(view.faint, true);
  assert.equal(view.why, 'same');
  assert.equal(view.cost, REPAINT.cost);
  const emblem = (team.emblem + 1) % 12;
  const moved = paintView(rich(MID), { livery: team.livery, emblem });
  assert.equal(moved.changed, true);
  assert.equal(moved.faint, false);
  assert.equal(moved.emblems.filter((s) => s.chosen).length, 1);
  assert.equal(moved.emblems[emblem].chosen, true);
});

test('paint: liveries worn by other teams are faint along the row that would make them, and picking one is refused as taken', () => {
  const other = MID.teams[5].livery;
  const sameDye = paintView(rich(MID), {
    livery: { dye: other.dye, pattern: (other.pattern + 1) % 3 },
    emblem: 0,
  });
  assert.equal(sameDye.patterns[other.pattern].faint, true);
  const samePattern = paintView(rich(MID), {
    livery: { dye: (other.dye + 1) % 16, pattern: other.pattern },
    emblem: 0,
  });
  assert.equal(samePattern.dyes[other.dye].faint, true);
  const taken = paintView(rich(MID), { livery: other, emblem: 0 });
  assert.equal(taken.faint, true);
  assert.equal(taken.why, 'taken');
  const own = paintView(MID);
  const mine = MID.teams[YOURS].livery;
  assert.equal(own.dyes[mine.dye].faint, false);
  assert.equal(own.patterns[mine.pattern].faint, false);
  const worn = new Set(
    MID.teams.slice(1).map((t) => `${t.livery.dye}/${t.livery.pattern}`)
  );
  own.dyes.forEach((s, dye) =>
    assert.equal(s.faint, worn.has(`${dye}/${mine.pattern}`))
  );
});

test('paint: a short balance makes Repaint faint for funds', () => {
  const team = MID.teams[YOURS];
  const poor = yours(MID, (t) => ({ ...t, balance: REPAINT.cost - 1 }));
  const view = paintView(poor, {
    livery: team.livery,
    emblem: (team.emblem + 1) % 12,
  });
  assert.equal(view.faint, true);
  assert.equal(view.why, 'funds');
});
