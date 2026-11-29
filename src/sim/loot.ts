import { LOOT, SHIP, HEAL, HEAL_COUNT } from './tuning.ts';
import { random, hash } from '../math/random.ts';
import {
  R,
  along,
  dot,
  normalize,
  rotateAbout,
  scale,
  tangentAt,
  type Vec3,
} from '../math/sphere.ts';
import type { Crew } from './battle.ts';
import type { Vessel } from './collision.ts';
import { RARITIES, type Rarity } from './gun-kinds.ts';
import { slotted, type Slotted } from './heal-slots.ts';
import type { Depth } from './grounding.ts';
import type { MatchSetup } from './setup.ts';
import { toEdge, type Cap } from './storm.ts';
import { weighed } from './weighed.ts';

const WAYS = 8;
const HALF_WAYS = 4;
const FEWEST_ON_RING = 8;
const DRAW_SALT = 0x100f;
const SPHERE_AREA = 4;
const GOLDEN_THREE = 3;
const GOLDEN_FIVE = 5;
const PHASE_SALT = 0xcac0;
const STILL_SPEED = 1e-3;

export interface Loot {
  id: number;
  at: Vec3;
  heal: Rarity;
  age: number;
  way: Vec3;
}

export interface LootField {
  pieces: readonly Loot[];
  next: number;
}

const STILL: Vec3 = [0, 0, 0];

export const healSpots = (rating: MatchSetup['heals']): number =>
  Math.round(HEAL.spots * HEAL_COUNT[rating]);

export const rolled = (
  draw: () => number,
  shares: Readonly<Record<Rarity, number>> = HEAL.found
): Rarity =>
  RARITIES[
    weighed(
      RARITIES.map((r) => shares[r]),
      draw()
    )
  ];

const open = (depth: Depth, p: Vec3) => depth(p) >= SHIP.draft + LOOT.open;

function roomy(depth: Depth, p: Vec3): boolean {
  if (!open(depth, p)) return false;
  for (let k = 0; k < WAYS; k++)
    if (
      !open(
        depth,
        along(p, tangentAt(p, (k * Math.PI) / HALF_WAYS), LOOT.room).p
      )
    )
      return false;
  return true;
}

function opened(depth: Depth, p: Vec3): Vec3 | null {
  if (roomy(depth, p)) return p;
  for (let d = LOOT.ring; d <= LOOT.shore; d += LOOT.ring) {
    const n = Math.max(
      FEWEST_ON_RING,
      Math.round((2 * Math.PI * d) / (2 * LOOT.ring))
    );
    for (let k = 0; k < n; k++) {
      const q = along(p, tangentAt(p, (2 * Math.PI * k) / n), d).p;
      if (roomy(depth, q)) return q;
    }
  }
  return null;
}

export interface LootLayout {
  strewn(): LootField;
  cached(f: LootField, cap: Cap, phase: number): LootField;
}

export function lootLayout(
  seed: number,
  depth: Depth,
  rating: MatchSetup['heals']
): LootLayout {
  return {
    strewn: () => strewn(seed, depth, healSpots(rating)),
    cached: (f: LootField, cap: Cap, phase: number) =>
      cached(f, cap, phase, seed, depth),
  };
}

const lying = (id: number, at: Vec3, heal: Rarity): Loot => ({
  id,
  at,
  heal,
  age: 0,
  way: STILL,
});

function strewn(seed: number, depth: Depth, spots: number): LootField {
  const draw = random(hash(seed, DRAW_SALT));
  const pieces: Loot[] = [];
  const axis = normalize([draw() - 0.5, draw() - 0.5, draw() - 0.5]),
    turn = draw() * 2 * Math.PI;
  const spin = (v: Vec3): Vec3 => rotateAbout(v, axis, turn);
  const cell = Math.sqrt((SPHERE_AREA * Math.PI * R * R) / spots),
    golden = Math.PI * (GOLDEN_THREE - Math.sqrt(GOLDEN_FIVE));
  for (let k = 0; k < spots; k++) {
    const y = 1 - (2 * (k + 0.5)) / spots,
      r = Math.sqrt(1 - y * y),
      phi = k * golden;
    const spot = spin([r * Math.cos(phi), y, r * Math.sin(phi)]);
    const p = along(
      spot,
      tangentAt(spot, draw() * 2 * Math.PI),
      draw() * cell * LOOT.scatter
    ).p;
    const at = opened(depth, p);
    const heal = rolled(draw),
      twice = draw() < LOOT.second,
      side = draw() * 2 * Math.PI;
    if (!at) continue;
    pieces.push(lying(pieces.length, at, heal));
    if (twice) {
      const q = along(at, tangentAt(at, side), LOOT.pair).p;
      pieces.push(lying(pieces.length, open(depth, q) ? q : at, rolled(draw)));
    }
  }
  return { pieces, next: pieces.length };
}

function cached(
  f: LootField,
  cap: Cap,
  phase: number,
  seed: number,
  depth: Depth
): LootField {
  const draw = random(hash(seed, PHASE_SALT + phase));
  const pieces = [...f.pieces];
  let next = f.next;
  for (let i = 0; i < HEAL.cache.count; i++) {
    const p = along(
      cap.center,
      tangentAt(cap.center, draw() * 2 * Math.PI),
      R * cap.radius * LOOT.within * Math.sqrt(draw())
    ).p;
    const heal = rolled(draw, HEAL.cache.found);
    const at = opened(depth, p);
    if (!at || toEdge(at, cap) < 0) continue;
    pieces.push(lying(next++, at, heal));
  }
  return { pieces, next };
}

export function scatterLoot(
  f: LootField,
  at: Vec3,
  heals: readonly Rarity[],
  seed: number
): LootField {
  const draw = random(hash(seed, f.next));
  const thrown = heals.map(
    (heal, k): Loot => ({
      ...lying(f.next + k, at, heal),
      way: scale(tangentAt(at, draw() * 2 * Math.PI), LOOT.kick + k),
    })
  );
  return { pieces: [...f.pieces, ...thrown], next: f.next + heals.length };
}

export function drifted(f: LootField, dt: number, depth: Depth): LootField {
  if (f.pieces.every((l) => l.way === STILL)) return f;
  const k = Math.max(0, 1 - dt * LOOT.drift);
  const pieces = f.pieces.map((l): Loot => {
    if (l.way === STILL) return l;
    const speed = Math.hypot(...l.way);
    if (speed < STILL_SPEED) return { ...l, age: l.age + dt, way: STILL };
    const moved = along(l.at, scale(l.way, 1 / speed), speed * dt);
    return open(depth, moved.p)
      ? { ...l, age: l.age + dt, at: moved.p, way: scale(moved.t, speed * k) }
      : { ...l, age: l.age + dt, way: STILL };
  });
  return { ...f, pieces };
}

export const REACH = Math.cos(LOOT.reach / R);

export const within = (p: Vec3, l: Loot) => dot(p, l.at) > REACH;

export interface Taken {
  id: number;
  ship: number;
  heal: Rarity;
  at: Vec3;
  slot: number;
}

export function swept(
  f: LootField,
  crews: readonly Crew[],
  fleet: readonly Vessel[]
): { lootField: LootField; crews: Crew[]; took: Taken[] } {
  let pieces = f.pieces,
    next = f.next;
  const took: Taken[] = [];
  const by = new Map(crews.map((c) => [c.id, c]));
  for (const v of [...fleet].sort((a, b) => a.id - b.id)) {
    let c = by.get(v.id);
    if (!c || c.health.hull <= 0) continue;
    const p = v.ship.at;
    if (!pieces.some((l) => within(p, l))) continue;
    const kept: Loot[] = [],
      thrown: Loot[] = [];
    for (const l of pieces) {
      const s: Slotted | null = within(p, l) ? slotted(c.hold, l.heal) : null;
      if (!s) {
        kept.push(l);
        continue;
      }
      c = { ...c, hold: s.hold };
      took.push({ id: l.id, ship: v.id, heal: l.heal, at: l.at, slot: s.slot });
      if (s.dropped) thrown.push(lying(next++, p, s.dropped));
    }
    pieces = [...kept, ...thrown];
    by.set(v.id, c);
  }
  return {
    lootField: { pieces, next },
    crews: crews.map((c) => by.get(c.id)!),
    took,
  };
}

export function heldHeals(c: Crew): Rarity[] {
  const heals: Rarity[] = [];
  for (const k of c.hold.items) if (k) heals.push(k);
  return heals;
}
