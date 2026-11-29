import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, newCareer, type Applied } from '../../src/career/apply.ts';
import type { Command, Reason } from '../../src/career/commands.ts';
import {
  designFrom,
  designLevels,
  designOf,
  targetOf,
} from '../../src/career/design.ts';
import { buildPrice, fitPrice } from '../../src/career/development.ts';
import { matchSetup } from '../../src/career/fit.ts';
import { winter } from '../../src/career/offseason.ts';
import { develop } from '../../src/career/record/race.ts';
import {
  buildCost,
  designGain,
  fitCost,
  focusedRate,
  gainRate,
  gainedLevel,
  unfocusedRate,
  wintered,
} from '../../src/career/rules/development.ts';
import { standInResult } from '../../src/career/standin.ts';
import {
  LINES,
  MECHANIC_STATS,
  type CareerState,
  type Design,
  type Focus,
  type Levels,
  type Line,
  type Part,
  type Role,
  type Team,
} from '../../src/career/state.ts';
import { ECONOMY, LEAGUE } from '../../src/career/tuning.ts';
import { KINDS, type GunKind } from '../../src/sim/gun-kinds.ts';
import type { MatchResult } from '../../src/sim/result.ts';

const YOURS = 0;
const RIVAL = 9;
const SEASON = LEAGUE.racesPerSeason;

const careerOf = (seed: string): CareerState =>
  newCareer({
    seed,
    name: 'Gull Racing',
    livery: { dye: 0, pattern: 0 },
    emblem: 0,
  });

const BASE = careerOf('workshop');

function accepted(applied: Applied): CareerState {
  if (!applied.ok) throw new Error(`refused for ${applied.reason}`);
  return applied.state;
}

const send = (state: CareerState, command: Command): CareerState =>
  accepted(apply(state, command));

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(Reflect.get(value, key));
  }
  return value;
}

const close = (a: number, b: number): void =>
  assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

function changeTeam(
  state: CareerState,
  index: number,
  change: (team: Team) => Team
): CareerState {
  return {
    ...state,
    teams: state.teams.map((team, i) => (i === index ? change(team) : team)),
  };
}

function freeAgent(state: CareerState, role: Role, skip = 0): number {
  const found = state.people.filter(
    (p) => p.contract === null && p.role === role
  )[skip];
  assert.ok(found);
  return found.id;
}

function hire(
  state: CareerState,
  team: number,
  role: Role,
  stats: readonly number[] | null
): CareerState {
  const id = freeAgent(state, role);
  const seated = changeTeam(state, team, (t) => ({
    ...t,
    seats: { ...t.seats, [role]: id },
  }));
  return {
    ...seated,
    people: seated.people.map((p) =>
      p.id === id
        ? {
            ...p,
            stats: stats === null ? p.stats : [...stats],
            contract: { team, wage: 10, clause: 0, racesLeft: 30 },
          }
        : p
    ),
  };
}

function fire(state: CareerState, team: number, role: Role): CareerState {
  return changeTeam(state, team, (t) => ({
    ...t,
    seats: { ...t.seats, [role]: null },
  }));
}

const allAt = (n: number, count: number): number[] =>
  Array.from({ length: count }, () => n);

const designerAt = (n: number) => allAt(n, LINES.length);

function designerWith(skills: Partial<Levels>): number[] {
  return LINES.map((line) => skills[line] ?? 10);
}

function mechanicWithThrift(thrift: number): number[] {
  return MECHANIC_STATS.map((stat) => (stat === 'thrift' ? thrift : 10));
}

const levels = (n: number): Levels => ({
  sails: n,
  rigging: n,
  rudder: n,
  hull: n,
  keel: n,
  mounts: n,
  gun: n,
});

const designed = (
  n: number,
  parts: Partial<Record<Part, number>> = {},
  guns: Partial<Record<GunKind, number>> = {}
): Design =>
  designFrom(
    (line) => parts[line] ?? n,
    (kind) => guns[kind] ?? n
  );

function shaped(
  state: CareerState,
  team: number,
  shape: Partial<Pick<Team, 'balance' | 'design' | 'pick' | 'focus'>> & {
    fitted?: Levels;
  }
): CareerState {
  return changeTeam(state, team, (t) => ({
    ...t,
    balance: shape.balance ?? t.balance,
    design: shape.design ?? t.design,
    pick: shape.pick ?? t.pick,
    focus: shape.focus === undefined ? t.focus : shape.focus,
    ships: [
      { ...t.ships[0], fitted: shape.fitted ?? t.ships[0].fitted },
      { ...t.ships[1], fitted: shape.fitted ?? t.ships[1].fitted },
    ],
  }));
}

const sendRaw = (state: CareerState, command: unknown): Applied =>
  Reflect.apply(apply, undefined, [state, command]);

function refusedUntouched(
  state: CareerState,
  command: unknown,
  reason: Reason
): void {
  const before = structuredClone(state);
  const applied = sendRaw(deepFreeze(state), command);
  assert.deepEqual(applied, { ok: false, reason }, JSON.stringify(command));
  assert.deepEqual(state, before);
}

function acceptedPlain(state: CareerState, command: Command): CareerState {
  const before = structuredClone(state);
  const next = send(deepFreeze(state), command);
  assert.deepEqual(state, before, 'the input is untouched');
  assert.deepEqual(JSON.parse(JSON.stringify(next)), next);
  return next;
}

test('the design gain at hand-worked points', () => {
  close(unfocusedRate(), 0.085);
  close(focusedRate(), 0.17);
  close(designGain(20, focusedRate()), 3.4);
  close(designGain(8, unfocusedRate()), 0.68);
  close(designGain(1, unfocusedRate()), 0.085);
  close(gainedLevel(55, 8, focusedRate()), 56.36);
  close(gainedLevel(95, 8, focusedRate()), 96.36);
  close(gainedLevel(5, 20, unfocusedRate()), 6.7);
  assert.equal(gainedLevel(99.9, 20, focusedRate()), 100);
  assert.equal(gainedLevel(100, 20, focusedRate()), 100);
  assert.equal(gainRate({ line: 'hull' }, 'hull'), focusedRate());
  assert.equal(gainRate({ line: 'hull' }, 'keel'), unfocusedRate());
  assert.equal(gainRate(null, 'hull'), unfocusedRate());
  assert.equal(gainRate({ line: 'gun' }, 'gun'), focusedRate());
});

test('the build and fit costs at hand-worked points', () => {
  assert.equal(buildCost(15, 5, null), 107);
  assert.equal(buildCost(50, 5, null), 1081);
  assert.equal(buildCost(6, 5, null), 11);
  assert.equal(buildCost(25, 5, 10), 205);
  assert.equal(buildCost(30, 20, 5), 167);
  assert.equal(buildCost(90, 5, null), 5100);
  assert.equal(buildCost(100, 5, 1), 6746);
  assert.equal(buildCost(100, 5, 20), 4131);
  assert.equal(buildCost(40, 40, null), 0);
  assert.equal(fitCost(5, null), 200);
  assert.equal(fitCost(6, null), 200);
  assert.equal(fitCost(20, null), 200);
  assert.equal(fitCost(40, null), 647);
  assert.equal(fitCost(50, null), 1081);
  assert.equal(fitCost(100, 20), 4131);
  assert.ok(buildCost(60, 10, 20) < buildCost(60, 10, 1));
  assert.ok(buildCost(60, 10, 1) < buildCost(60, 10, null));
});

test('SetFocus sets a line or nothing, and only that', () => {
  for (const phase of ['lobby', 'offseason'] as const) {
    const state = { ...BASE, phase };
    const focuses: Focus[] = [{ line: 'hull' }, { line: 'gun' }];
    for (const team of [YOURS, RIVAL])
      for (const focus of focuses) {
        const next = acceptedPlain(state, { type: 'SetFocus', team, focus });
        assert.deepEqual(
          next,
          changeTeam(state, team, (t) => ({ ...t, focus }))
        );
        const cleared = acceptedPlain(next, {
          type: 'SetFocus',
          team,
          focus: null,
        });
        assert.deepEqual(cleared, state);
      }
  }
});

test('SetFocus is refused for the same focus, a gun kind and a bad field', () => {
  const state = shaped(BASE, YOURS, { focus: { line: 'keel' } });
  const focus = (f: Focus): Command => ({
    type: 'SetFocus',
    team: YOURS,
    focus: f,
  });
  const raw = (f: unknown) => ({ type: 'SetFocus', team: YOURS, focus: f });
  refusedUntouched(state, focus({ line: 'keel' }), 'same');
  refusedUntouched(shaped(state, YOURS, { focus: null }), focus(null), 'same');
  refusedUntouched(state, raw({ gun: 'mortar' }), 'invalid');
  refusedUntouched(state, raw({ line: 'deck' }), 'invalid');
  refusedUntouched(
    { ...state, phase: 'racing' },
    focus({ line: 'hull' }),
    'phase'
  );
  const switched = acceptedPlain(state, focus({ line: 'gun' }));
  assert.deepEqual(switched.teams[YOURS].focus, { line: 'gun' });
  const back = acceptedPlain(switched, focus({ line: 'keel' }));
  assert.deepEqual(back, state);
});

test('PickGun moves the designer to any kind, with or without a designer, and only that', () => {
  const pick = (team: number, kind: unknown) => ({
    type: 'PickGun',
    team,
    kind,
  });
  for (const team of [YOURS, RIVAL]) {
    const from = BASE.teams[team].pick;
    for (const kind of KINDS) {
      if (kind === from) {
        refusedUntouched(BASE, pick(team, kind), 'same');
        continue;
      }
      const next = acceptedPlain(BASE, { type: 'PickGun', team, kind });
      assert.deepEqual(
        next,
        changeTeam(BASE, team, (t) => ({ ...t, pick: kind }))
      );
    }
  }
  assert.equal(BASE.teams[YOURS].seats.designer, null);
  assert.equal(BASE.teams[YOURS].pick, 'cannon');
  refusedUntouched(BASE, pick(YOURS, 'musket'), 'invalid');
  refusedUntouched(
    { ...BASE, phase: 'racing' },
    pick(YOURS, 'mortar'),
    'phase'
  );
});

test('Build sets the fitted level to the design level and charges the build cost', () => {
  const state = shaped(BASE, YOURS, {
    balance: 5000,
    design: designed(5, { hull: 15, keel: 50 }),
    fitted: levels(5),
  });
  const built = acceptedPlain(state, {
    type: 'Build',
    team: YOURS,
    slot: 1,
    line: 'hull',
  });
  const team = built.teams[YOURS];
  assert.equal(team.balance, 5000 - 107);
  assert.equal(team.ships[1].fitted.hull, 15);
  assert.deepEqual(team.ships[0], state.teams[YOURS].ships[0]);
  assert.deepEqual(
    built,
    changeTeam(state, YOURS, (t) => ({
      ...t,
      balance: 4893,
      ships: [
        t.ships[0],
        { ...t.ships[1], fitted: { ...t.ships[1].fitted, hull: 15 } },
      ],
    }))
  );
  const keel = acceptedPlain(built, {
    type: 'Build',
    team: YOURS,
    slot: 0,
    line: 'keel',
  });
  assert.equal(keel.teams[YOURS].balance, 4893 - 1081);
  assert.equal(keel.teams[YOURS].ships[0].fitted.keel, 50);
});

test('a mechanic’s Thrift makes building cheaper, and none counts as 0', () => {
  const base = shaped(BASE, YOURS, {
    balance: 5000,
    design: designed(5, { keel: 25 }),
    fitted: levels(5),
  });
  const thrifty = hire(base, YOURS, 'mechanic', mechanicWithThrift(10));
  assert.equal(buildPrice(base, YOURS, 0, 'keel'), 256);
  assert.equal(buildPrice(thrifty, YOURS, 0, 'keel'), 205);
  const built = send(thrifty, {
    type: 'Build',
    team: YOURS,
    slot: 0,
    line: 'keel',
  });
  assert.equal(built.teams[YOURS].balance, 5000 - 205);
});

test('Build is refused when nothing would change, when short of funds and for a bad field', () => {
  const state = shaped(BASE, YOURS, {
    balance: 106,
    design: designed(5, { hull: 15 }),
    fitted: levels(5),
  });
  const build = (slot: number, line: Line): Command => ({
    type: 'Build',
    team: YOURS,
    slot,
    line,
  });
  const raw = (slot: unknown, line: unknown) => ({
    type: 'Build',
    team: YOURS,
    slot,
    line,
  });
  refusedUntouched(state, build(0, 'keel'), 'same');
  refusedUntouched(state, build(0, 'hull'), 'funds');
  refusedUntouched(state, raw(2, 'hull'), 'invalid');
  refusedUntouched(state, raw(0, 'deck'), 'invalid');
  refusedUntouched(state, raw(-1, 'hull'), 'invalid');
  refusedUntouched({ ...state, phase: 'racing' }, build(0, 'hull'), 'phase');
  const exact = shaped(state, YOURS, { balance: 107 });
  const built = acceptedPlain(exact, build(0, 'hull'));
  assert.equal(built.teams[YOURS].balance, 0);
  refusedUntouched(built, build(0, 'hull'), 'same');
  const indebted = shaped(state, YOURS, { balance: -100 });
  refusedUntouched(indebted, build(0, 'hull'), 'funds');
});

test('a rival builds by the same rules', () => {
  const team = BASE.teams[RIVAL];
  const slot = 1;
  const ship = team.ships[slot];
  const line = LINES.find(
    (l) => ship.fitted[l] < targetOf(team.design, ship, l)
  );
  assert.ok(line);
  const price = buildPrice(BASE, RIVAL, slot, line);
  assert.equal(
    price,
    buildCost(
      targetOf(team.design, ship, line),
      team.ships[slot].fitted[line],
      BASE.people.find((p) => p.id === team.seats.mechanic)?.stats[
        MECHANIC_STATS.indexOf('thrift')
      ] ?? null
    )
  );
  const built = acceptedPlain(BASE, { type: 'Build', team: RIVAL, slot, line });
  assert.equal(built.teams[RIVAL].balance, team.balance - price);
  assert.equal(
    built.teams[RIVAL].ships[slot].fitted[line],
    targetOf(team.design, ship, line)
  );
  const broke = shaped(BASE, RIVAL, { balance: price - 1 });
  refusedUntouched(broke, { type: 'Build', team: RIVAL, slot, line }, 'funds');
});

test('Build on the Gun line reaches the design of the kind the ship carries, not the pick', () => {
  const state = shaped(BASE, YOURS, {
    balance: 5000,
    design: designed(5, {}, { cannon: 15, mortar: 50 }),
    pick: 'mortar',
    fitted: levels(5),
  });
  assert.equal(state.teams[YOURS].ships[0].gun, 'cannon');
  assert.equal(buildPrice(state, YOURS, 0, 'gun'), 107);
  const built = acceptedPlain(state, {
    type: 'Build',
    team: YOURS,
    slot: 0,
    line: 'gun',
  });
  assert.equal(built.teams[YOURS].ships[0].fitted.gun, 15);
  assert.equal(built.teams[YOURS].balance, 5000 - 107);
  refusedUntouched(
    built,
    { type: 'Build', team: YOURS, slot: 0, line: 'gun' },
    'same'
  );
});

test('FitGun fits the kind at its own design, priced as a build from 5 with a 200 floor, and swapping back costs again', () => {
  const state = shaped(BASE, YOURS, {
    balance: 2000,
    design: designed(5, {}, { scatter: 40, mortar: 12 }),
    fitted: { ...levels(5), gun: 10 },
  });
  assert.equal(fitPrice(state, YOURS, 'scatter'), 647);
  assert.equal(fitPrice(state, YOURS, 'mortar'), 200);
  assert.equal(fitPrice(state, YOURS, 'cannon'), 200);
  const fitted = acceptedPlain(state, {
    type: 'FitGun',
    team: YOURS,
    slot: 0,
    kind: 'scatter',
  });
  const ship = fitted.teams[YOURS].ships[0];
  assert.equal(ship.gun, 'scatter');
  assert.deepEqual(ship.fitted, { ...levels(5), gun: 40 });
  assert.equal(fitted.teams[YOURS].balance, 2000 - 647);
  assert.deepEqual(fitted.teams[YOURS].ships[1], state.teams[YOURS].ships[1]);
  const back = acceptedPlain(fitted, {
    type: 'FitGun',
    team: YOURS,
    slot: 0,
    kind: 'cannon',
  });
  assert.equal(back.teams[YOURS].ships[0].fitted.gun, 5);
  assert.equal(back.teams[YOURS].balance, 2000 - 647 - 200);
  const again = acceptedPlain(back, {
    type: 'FitGun',
    team: YOURS,
    slot: 0,
    kind: 'scatter',
  });
  assert.equal(again.teams[YOURS].ships[0].fitted.gun, 40);
  assert.equal(again.teams[YOURS].balance, 2000 - 647 - 200 - 647);
});

test('FitGun is refused for the fitted kind, short funds and a bad field, and any kind fits', () => {
  const state = shaped(BASE, YOURS, { balance: 199 });
  const fit = (slot: number, kind: GunKind): Command => ({
    type: 'FitGun',
    team: YOURS,
    slot,
    kind,
  });
  const raw = (slot: unknown, kind: unknown) => ({
    type: 'FitGun',
    team: YOURS,
    slot,
    kind,
  });
  refusedUntouched(state, fit(1, 'cannon'), 'same');
  refusedUntouched(state, fit(1, 'scatter'), 'funds');
  refusedUntouched(state, raw(2, 'scatter'), 'invalid');
  refusedUntouched(state, raw(0, 'musket'), 'invalid');
  refusedUntouched({ ...state, phase: 'racing' }, fit(0, 'scatter'), 'phase');
  const exact = shaped(state, YOURS, { balance: 200 });
  for (const kind of KINDS.filter((k) => k !== 'cannon'))
    assert.equal(acceptedPlain(exact, fit(1, kind)).teams[YOURS].balance, 0);
});

function placed(state: CareerState): MatchResult {
  return standInResult(matchSetup(state, { hands: 'player' }));
}

function race(state: CareerState): CareerState {
  const started = send(state, { type: 'StartRace', team: YOURS });
  return send(started, {
    type: 'RecordRace',
    team: YOURS,
    result: placed(started),
  });
}

function sailOn(state: CareerState): CareerState {
  const raced = race(state);
  return raced.phase === 'lobby'
    ? send(raced, { type: 'MarkRead', team: YOURS })
    : raced;
}

test('step 4 gains every line at the focused or unfocused rate, only with a designer', () => {
  const skills = designerWith({ sails: 20, hull: 8, gun: 4 });
  const start = shaped(hire(BASE, YOURS, 'designer', skills), YOURS, {
    design: designed(5, { hull: 55 }),
    focus: { line: 'hull' },
  });
  const developed = develop(start);
  const design = developed.teams[YOURS].design;
  close(design.hull, 55 + 8 * focusedRate());
  close(design.sails, 5 + 20 * unfocusedRate());
  close(design.guns.cannon, 5 + 4 * unfocusedRate());
  close(design.keel, 5 + 10 * unfocusedRate());
  for (const line of LINES)
    assert.equal(
      designOf(developed.teams[YOURS], line),
      gainedLevel(
        designOf(start.teams[YOURS], line),
        skills[LINES.indexOf(line)],
        gainRate({ line: 'hull' }, line)
      )
    );
  assert.deepEqual(developed.teams[YOURS].ships, start.teams[YOURS].ships);
  const alone = fire(start, YOURS, 'designer');
  assert.deepEqual(develop(alone).teams[YOURS], alone.teams[YOURS]);
  for (let team = 1; team < LEAGUE.teams; team++) {
    const before = start.teams[team];
    const after = developed.teams[team];
    const id = before.seats.designer;
    const designer = start.people.find((p) => p.id === id);
    assert.ok(designer);
    for (const line of LINES)
      assert.equal(
        designOf(after, line),
        gainedLevel(
          designOf(before, line),
          designer.stats[LINES.indexOf(line)],
          gainRate(before.focus, line)
        ),
        `team ${team} ${line}`
      );
  }
});

test('step 4 caps design levels at 100', () => {
  const start = shaped(hire(BASE, YOURS, 'designer', designerAt(20)), YOURS, {
    design: designed(99.9, { hull: 100 }),
    focus: { line: 'sails' },
  });
  assert.deepEqual(
    develop(start).teams[YOURS].design,
    designed(
      100,
      {},
      { scatter: 99.9, repeater: 99.9, harpoon: 99.9, mortar: 99.9 }
    )
  );
});

test('only the pick grows, at Gun × the rate, doubled by the Gun focus, and nothing grows without a designer', () => {
  const skills = designerWith({ gun: 8 });
  const start = shaped(hire(BASE, YOURS, 'designer', skills), YOURS, {
    design: designed(5, {}, { mortar: 20 }),
    pick: 'harpoon',
  });
  const once = develop(start).teams[YOURS].design.guns;
  close(once.harpoon, 5 + 8 * unfocusedRate());
  for (const kind of KINDS.filter((k) => k !== 'harpoon'))
    assert.equal(once[kind], start.teams[YOURS].design.guns[kind], kind);
  const focused = develop(shaped(start, YOURS, { focus: { line: 'gun' } }));
  close(focused.teams[YOURS].design.guns.harpoon, 5 + 8 * focusedRate());
  const moved = develop(shaped(start, YOURS, { pick: 'mortar' }));
  close(moved.teams[YOURS].design.guns.mortar, 20 + 8 * unfocusedRate());
  assert.equal(moved.teams[YOURS].design.guns.harpoon, 5);
  const unmanned = fire(start, YOURS, 'designer');
  assert.deepEqual(develop(unmanned).teams[YOURS], unmanned.teams[YOURS]);
});

test('winter rots every kind’s design like any part, and the fitted gun toward its own kind', () => {
  const state = shaped(BASE, YOURS, {
    design: designed(5, { hull: 45 }, { cannon: 25, mortar: 65 }),
    fitted: { ...levels(5), gun: 25, hull: 45 },
  });
  const cold = winter(state).teams[YOURS];
  const rot = (n: number) => wintered(n, ECONOMY.winter);
  assert.deepEqual(
    cold.design,
    designed(5, { hull: rot(45) }, { cannon: rot(25), mortar: rot(65) })
  );
  assert.ok(cold.ships[0].fitted.gun <= rot(25));
});

function season(state: CareerState): CareerState[] {
  const states = [state];
  let current = state;
  for (let n = 0; n < SEASON; n++) {
    current = sailOn(current);
    states.push(current);
  }
  return states;
}

const raced = (state: CareerState): Levels =>
  state.lastOffseason?.design.before ?? designLevels(state.teams[YOURS]);

const gainOver = (states: readonly CareerState[], line: Line): number =>
  raced(states[states.length - 1])[line] - raced(states[0])[line];

function withDesigner(stats: readonly number[], focus: Focus): CareerState {
  return send(hire(BASE, YOURS, 'designer', stats), {
    type: 'SetFocus',
    team: YOURS,
    focus,
  });
}

test('over a season a better designer gains faster on every line', () => {
  const good = season(withDesigner(designerAt(18), { line: 'rudder' }));
  const poor = season(withDesigner(designerAt(3), { line: 'rudder' }));
  const none = season(
    send(BASE, { type: 'SetFocus', team: YOURS, focus: { line: 'rudder' } })
  );
  for (const line of LINES) {
    assert.ok(gainOver(good, line) > gainOver(poor, line), line);
    assert.ok(gainOver(poor, line) > 0, line);
    assert.equal(gainOver(none, line), 0, line);
  }
  for (const states of [good, poor])
    for (let n = 1; n < states.length; n++)
      for (const line of LINES)
        assert.ok(raced(states[n])[line] >= raced(states[n - 1])[line]);
});

test('over a season the focus changes which line gains most', () => {
  const sails = season(withDesigner(designerAt(12), { line: 'sails' }));
  const hull = season(withDesigner(designerAt(12), { line: 'hull' }));
  assert.ok(gainOver(sails, 'sails') > gainOver(hull, 'sails'));
  assert.ok(gainOver(hull, 'hull') > gainOver(sails, 'hull'));
  assert.ok(gainOver(sails, 'sails') > gainOver(sails, 'hull'));
  assert.ok(gainOver(hull, 'hull') > gainOver(hull, 'sails'));
  close(gainOver(sails, 'keel'), gainOver(hull, 'keel'));
  const gun = season(withDesigner(designerAt(12), { line: 'gun' }));
  assert.ok(gainOver(gun, 'gun') > gainOver(sails, 'gun'));
  close(gainOver(gun, 'gun'), gainOver(sails, 'sails'));
});

test('the workshop strip shows the real before and after of the race', () => {
  const states = season(withDesigner(designerAt(12), { line: 'mounts' }));
  for (let n = 1; n < states.length; n++) {
    const report = states[n].lastRace;
    assert.ok(report);
    assert.deepEqual(report.workshop, {
      focus: { line: 'mounts' },
      pick: 'cannon',
      before: raced(states[n - 1]).mounts,
      after: raced(states[n]).mounts,
    });
    assert.ok(report.workshop.after > report.workshop.before);
  }
  const gun = season(
    send(withDesigner(designerAt(8), { line: 'gun' }), {
      type: 'PickGun',
      team: YOURS,
      kind: 'scatter',
    })
  );
  for (let n = 1; n < gun.length; n++)
    assert.deepEqual(gun[n].lastRace?.workshop, {
      focus: { line: 'gun' },
      pick: 'scatter',
      before: raced(gun[n - 1]).gun,
      after: raced(gun[n]).gun,
    });
  const none = season(BASE);
  for (const state of none.slice(1))
    assert.equal(state.lastRace?.workshop, null);
});

test('rivals gain from their own designers in a real season', () => {
  const states = season(BASE);
  for (let team = 1; team < LEAGUE.teams; team++) {
    const designer = BASE.teams[team].seats.designer;
    for (const line of LINES)
      if (designer !== null)
        assert.ok(
          designOf(states[SEASON - 1].teams[team], line) >
            designOf(BASE.teams[team], line),
          `team ${team} ${line}`
        );
  }
});

test('development is deterministic and plain data throughout', () => {
  const start = withDesigner(designerAt(15), { line: 'gun' });
  const first = season(start);
  const second = season(structuredClone(start));
  assert.deepEqual(first, second);
  for (const state of first)
    assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
});

test('rivals start developing and fitting their favourite kind', () => {
  for (let team = 1; team < LEAGUE.teams; team++) {
    const t = BASE.teams[team];
    assert.equal(t.pick, t.taste[0], `team ${team}`);
    for (const ship of t.ships) assert.equal(ship.gun, t.taste[0]);
    for (const kind of KINDS.filter((k) => k !== t.pick))
      assert.equal(t.design.guns[kind], 5);
  }
});
