import { R, scale, type Vec3 } from '../../src/math/sphere.ts';
import type { Anchor } from '../../src/planet/lattice.ts';
import { createSwell, type Swell } from '../../src/planet/sea/swell.ts';
import type { World } from '../../src/planet/world.ts';
import { lookOf } from '../../src/play/livery-look.ts';
import {
  anchorDropped,
  playStateOf,
  raceBegun,
  type PlayState,
} from '../../src/play/matches.ts';
import { after } from '../../src/play/match-reads.ts';
import { livery } from '../../src/play/outfit.ts';
import type { Look, Snapshot } from '../../src/render/snapshot.ts';
import {
  watersFrom,
  type WaterCharts,
  type Waters,
} from '../../src/sim/depths.ts';
import type { Rarity } from '../../src/sim/gun-kinds.ts';
import { PLAYER } from '../../src/sim/match.ts';
import type { ShipPose } from '../../src/sim/pose.ts';
import type { MatchSetup, ShipValues } from '../../src/sim/setup.ts';
import { ballFrom } from '../../src/sim/shot.ts';
import type { Helm, ShipState } from '../../src/sim/ship.ts';
import { RIDE } from '../../src/sim/tuning.ts';
import {
  hurt,
  placeAtSea,
  rigged,
  strewn,
  volleyed,
  type ShipAtSea,
  type Rig,
} from '../sim/debug.ts';
import { heldMatch, type HeldMatch } from '../sim/held.ts';

const SHOT_RISE = 3;
const SHOT_SPEED = 90;

export interface DressedShip extends ShipAtSea {
  look: Look;
}

export interface DebugDamage {
  wear: 0 | 1 | 2;
}

export interface HeldParts extends Held {
  readonly sea: Swell;
}

export interface Held {
  state: PlayState;
  readonly start: { at: Vec3; bearing: number };
  match(): HeldMatch;
  next(stage: (m: HeldMatch) => void): void;
  steer(helm: ((s: ShipState) => Helm) | null): void;
}

interface Making {
  made: HeldMatch | null;
  staged: ((m: HeldMatch) => void) | null;
}

function making(k: Making, m: HeldMatch): HeldMatch {
  k.staged?.(m);
  k.staged = null;
  k.made = m;
  return m;
}

function madeOf({ made }: Making): HeldMatch {
  if (!made) throw new Error('no race has been made yet');
  return made;
}

function stagedNext(k: Making, stage: (m: HeldMatch) => void): void {
  k.staged = stage;
}

function steered({ made }: Making, helm: ((s: ShipState) => Helm) | null) {
  if (made) made.helm = helm;
}

export function heldState(
  waters: Waters,
  start: { at: Vec3; bearing: number },
  idle: ShipValues
): Held {
  const k: Making = { made: null, staged: null };
  const state = playStateOf(waters, start, idle, (setup, w) =>
    making(k, heldMatch(setup, w))
  );
  return {
    state,
    start,
    match: () => madeOf(k),
    next: (stage) => stagedNext(k, stage),
    steer: (helm) => steered(k, helm),
  };
}

export function heldParts(
  world: World,
  anchors: readonly Anchor[],
  charts: WaterCharts,
  start: { at: Vec3; bearing: number },
  idle: ShipValues
): HeldParts {
  const sea = createSwell(anchors, world.planet.height, world.climate.seaWind, {
    shortest: RIDE.shortest,
  });
  const held = heldState(
    watersFrom(world.planet, charts, sea.hull),
    start,
    idle
  );
  held.state = anchorDropped(held.state, start);
  return Object.assign(held, { sea });
}

export function atSea(
  held: Held,
  setup: MatchSetup,
  others: readonly DressedShip[],
  rig?: Rig
): ShipPose {
  held.next((m) => {
    if (rig) rigged(m.state, rig);
    placeAtSea(m.state, held.start, others);
  });
  const own = lookOf(livery(held.state), 0);
  held.state = raceBegun(held.state, setup, (id) =>
    id === PLAYER ? own : others[id - 1].look
  );
  return after(held.state, PLAYER)!;
}

export const strew = (m: HeldMatch, at: Vec3, heals: readonly Rarity[]): void =>
  strewn(m.state, at, heals);

export const hurtShip = (m: HeldMatch, id: number, points: number): void =>
  hurt(m.state, id, points);

export function shoot(m: HeldMatch, id: number, damage: number): void {
  const on = m.view.vessel(id)?.ship.at,
    sides = m.view.teams(),
    by = m.view
      .alive()
      .find((k) => k !== id && (!sides || sides[k] !== sides[id]));
  if (!on || by === undefined) return;
  volleyed(m.state, [
    ballFrom(
      by,
      'cannon',
      scale(on, R + SHOT_RISE),
      scale(on, -1),
      SHOT_SPEED,
      damage,
      on
    ),
  ]);
}

export function worn(scene: Snapshot, damage: DebugDamage | null): Snapshot {
  if (damage) for (const d of scene.ships) if (d.afloat) d.wear = damage.wear;
  return scene;
}
