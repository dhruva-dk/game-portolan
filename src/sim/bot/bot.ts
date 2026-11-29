import { distance, type Vec3 } from '../../math/sphere.ts';
import type { Order } from '../battle.ts';
import { type Brain, BOT, ROAM_URGE } from './tuning.ts';
import type { Temper } from './temper.ts';
import { STEP } from '../fixed-step.ts';
import { aimAndFire, aimMemory } from './aim.ts';
import type { Helm } from '../ship.ts';
import { choose, momentum, type Option } from './utility.ts';
import {
  inSight,
  roll,
  type Ctx,
  type Intent,
  type Memory,
  type Own,
  type Sea,
  type Seen,
} from './context.ts';
import { type Mode } from './tuning.ts';
import { steerMemory, steer } from './steer.ts';
import { lookMemory, perceive } from './perceive.ts';
import { lose, navigate, pathMemory } from './path.ts';
import { mark, ramMemory } from './ram.ts';
import {
  healAct,
  healUrge,
  lootAct,
  lootTime,
  lootUrge,
  askForSupplies,
  supplyMemory,
} from './supplies.ts';
import { claimAct, claimMemory, claimUrge } from './claim.ts';
import { huntAct, huntMemory, huntUrge } from './hunt.ts';
import {
  away,
  fightUrge,
  fleeGoal,
  fleeUrge,
  holdsFire,
  mood,
  moodMemory,
  wounded,
} from './fight.ts';
import { sightingsMemory, note } from './sightings.ts';
import { placeMemory, survey } from './placing.ts';
import { roamGoal } from './roam.ts';
import { keptInside, stormGoal, stormUrge } from './storm.ts';
import { NOTHING, type Ask } from '../heal-use.ts';
import { GOLDEN_PRIME } from '../../math/random.ts';

export type { Memory, Own, Sea, Seen } from './context.ts';
export type { Mode } from './tuning.ts';
export { BOT } from './tuning.ts';
export { sank } from './fight.ts';

export interface Bot {
  readonly seed: number;
  readonly brain: Brain;
  readonly temper: Temper;
  readonly weights: readonly number[];
}

export interface ChoiceMemory {
  clock: number;
  think: number;
  mode: Mode;
  since: number;
  goal: Vec3;
  hitBy: number;
  hitT: number;
  shotBy: number;
  shotT: number;
}

export const freshMemory = (seed: number, at: Vec3): Memory => ({
  rand: (seed * GOLDEN_PRIME) >>> 0,
  clock: 0,
  think: 1 + ((seed >>> 0) % BOT.every),
  mode: 'roam',
  since: 0,
  goal: at,
  ...lookMemory(at),
  hitBy: -1,
  hitT: -Infinity,
  shotBy: -1,
  shotT: -Infinity,
  ...moodMemory(),
  ...ramMemory(),
  ...pathMemory(),
  ...steerMemory(at),
  ...supplyMemory(),
  ...claimMemory(),
  ...huntMemory(),
  ...placeMemory(),
  ...sightingsMemory(),
  ...aimMemory(),
});

export const rammed = (m: Memory, by: number): Memory => ({
  ...m,
  hitBy: by,
  hitT: m.clock,
});

export const bruised = (m: Memory, damage: number): Memory =>
  wounded(m, damage);

export const shot = (m: Memory, by: number, damage = 0): Memory => ({
  ...wounded(m, damage),
  shotBy: by,
  shotT: m.clock,
});

export function think(
  own: Own,
  others: readonly Seen[],
  sea: Sea,
  memory: Memory,
  who: Bot,
  dt = STEP
): { helm: Helm; order: Order; ask: Ask; memory: Memory } {
  const m: Memory = {
    ...memory,
    clock: memory.clock + dt,
    since: memory.since + dt,
    think: memory.think - 1,
  };
  const c: Ctx = {
    own,
    others,
    sea,
    m,
    b: who.brain,
    t: who.temper,
    foe: null,
    foeD: Infinity,
    seed: who.seed,
  };
  lootTime(c, dt);
  mood(c, dt);
  if (m.think <= 0) {
    m.think = BOT.every;
    perceive(c);
    note(c);
    survey(c);
    decide(c, who.weights);
  }
  c.foe = m.foe >= 0 ? (others.find((o) => o.id === m.foe) ?? null) : null;
  c.foeD = c.foe ? distance(own.ship.at, c.foe.ship.at) : Infinity;
  const intent = intentOf(m),
    way = navigate(c, mark(c, intent, dt), intent.foe, dt),
    { helm, lost } = steer(c, way, dt);
  if (lost) lose(m);
  const seen = inSight(c) ? c.foe : null;
  const order: Order = aimAndFire(c, seen, own.crew.gun.kind, holdsFire(c), dt);
  const ask = m.think === BOT.every ? askForSupplies(c) : NOTHING;
  return { helm, order, ask, memory: m };
}

const intentOf = (m: Memory): Intent => ({
  goal: m.goal,
  foe: m.mode === 'fight' ? m.foe : -1,
  arrive: m.mode === 'loot' || m.mode === 'heal' ? 'gently' : 'through',
});

interface Choice extends Option<Ctx> {
  readonly mode: Mode;
  act(c: Ctx): Vec3;
}

const roam: Choice = {
  name: 'roam',
  mode: 'roam',
  score: () => ROAM_URGE,
  act: (c) => {
    const { m } = c;
    if (
      m.mode !== 'roam' ||
      m.since > c.b.roaming.roam ||
      distance(c.own.ship.at, m.goal) < c.b.roaming.arrive
    ) {
      m.since = 0;
      return roamGoal(c);
    }
    return m.goal;
  },
};

const OPTIONS: readonly Choice[] = [
  { name: 'storm', mode: 'storm', score: stormUrge, act: stormGoal },
  {
    name: 'heal',
    mode: 'heal',
    score: healUrge,
    act: (c) => healAct(c, (d) => keptInside(c, away(c, c.m.last, d))),
  },
  { name: 'flee', mode: 'flee', score: fleeUrge, act: fleeGoal },
  { name: 'fight', mode: 'fight', score: fightUrge, act: (c) => c.m.last },
  { name: 'hunt', mode: 'hunt', score: huntUrge, act: huntAct },
  { name: 'loot', mode: 'loot', score: lootUrge, act: lootAct },
  { name: 'claim', mode: 'claim', score: claimUrge, act: claimAct },
  roam,
];

export const botAt = (seed: number, brain: Brain, temper: Temper): Bot => ({
  seed,
  brain,
  temper,
  weights: OPTIONS.map((x) => brain.choice[x.mode] * temper.wants[x.mode]),
});

function decide(c: Ctx, weights: readonly number[]): void {
  const { m } = c;
  c.foe =
    m.foe >= 0 && inSight(c)
      ? (c.others.find((o) => o.id === m.foe) ?? null)
      : null;
  c.foeD = c.foe ? distance(c.own.ship.at, c.foe.ship.at) : Infinity;
  const current = OPTIONS.findIndex((o) => o.mode === m.mode);
  const o =
    OPTIONS[
      choose(
        OPTIONS,
        weights,
        c,
        current,
        c.t.skill,
        () => roll(m),
        momentum(m.since)
      )
    ] ?? OPTIONS[OPTIONS.length - 1];
  if (o.mode !== m.mode) {
    [m.mode, m.since] = [o.mode, 0];
    lose(m);
  }
  m.goal = o.act(c);
}
