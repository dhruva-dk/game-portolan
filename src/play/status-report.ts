import { ARRIVAL_CAMERA } from './tuning.ts';
import { R, distance, normalize, type Vec3 } from '../math/sphere.ts';
import type { Crew } from '../sim/battle.ts';
import type { Vessel } from '../sim/collision.ts';
import { laid, reloadOf, spreadOf, type Gun, type Laying } from '../sim/gun.ts';
import { sunk } from '../sim/health.ts';
import { PLAYER } from '../sim/match.ts';
import type { ShipPose } from '../sim/pose.ts';
import type { Sight } from '../sim/sight.ts';
import { toEdge } from '../sim/storm.ts';
import { calmShare, regainRate } from '../sim/territory-regain.ts';
import { GUN, GUNS, SHIELD } from '../sim/tuning.ts';
import type { Rise } from '../planet/land/planet.ts';
import type { Eye } from '../render/snapshot.ts';
import { PLAYER_SHIP, type Deed, type Status } from './player.ts';
import { createMoments } from './moments.ts';
import { placed, type Point, type View } from './projection.ts';
import type { PlayState } from './state.ts';

interface Lens {
  eye(): Eye;
  axes(): { ahead: Vec3 };
  sight(): Sight;
}

interface Watching {
  watch: number;
  steering: boolean;
  last: ShipPose;
  arrival: number | null;
  between: number;
}

interface Ground {
  depth: (p: Vec3) => number;
  rises: readonly Rise[];
}

const reloading = (g: Gun, c: Crew): number | null =>
  g.reload > 0 ? 1 - g.reload / reloadOf(g.kind, c.values.reloadFactor) : null;

const moved = (a: Vec3, b: Vec3) =>
  Math.abs(a[0] - b[0]) * R > 1 ||
  Math.abs(a[1] - b[1]) * R > 1 ||
  Math.abs(a[2] - b[2]) * R > 1;

const far = (eye: Eye, fall: Vec3) => {
  const up = R + GUN.up,
    e = eye.position,
    x = fall[0] * up - e[0],
    y = fall[1] * up - e[1],
    z = fall[2] * up - e[2];
  return Math.sqrt(x * x + y * y + z * z);
};

export function createStatusReport(
  state: PlayState,
  start: { at: Vec3 },
  moored: { topSpeed: number; hullPoints: number },
  ground: Ground,
  lens: Lens
) {
  let calm: { center: Vec3; radius: number } = {
    center: [0, 0, 1],
    radius: -1,
  };

  const report: Status = {
    at: start.at,
    heading: start.at,
    facing: start.at,
    arriving: 0,
    top: moored.topSpeed,
    hull: 0,
    hullMax: moored.hullPoints,
    shield: 0,
    shieldMax: SHIELD.most,
    refilling: false,
    gun: null,
    afloat: 0,
    sea: 0,
    sunk: false,
    storm: 0,
    closing: false,
    final: false,
    eye: calm,
    next: null,
    outside: 0,
    cut: false,
    crate: null,
    reticle: null,
    moments: [],
    race: null,
  };
  const holding: NonNullable<Status['gun']> = {
    kind: 'cannon',
    rounds: 0,
    ready: 1,
    charge: null,
    locked: false,
  };
  const aim: NonNullable<Status['reticle']> = {
    fall: null,
    reach: false,
    spread: 0,
    lob: false,
  };
  const fallAt: Point = { x: 0, y: 0 },
    crateAt: Point = { x: 0, y: 0 },
    screen: View = { width: 0, height: 0 };
  const closesTo: { center: Vec3; radius: number } = {
    center: start.at,
    radius: 0,
  };

  const inHandOf = (g: Gun, c: Crew, locked: boolean) => {
    holding.kind = g.kind;
    holding.rounds = g.rounds;
    holding.ready = reloading(g, c) ?? 1;
    holding.charge = g.windup > 0 ? 1 - g.windup / GUNS[g.kind].windup : null;
    holding.locked = locked;
    return holding;
  };
  const reticleOf = (lay: Laying, g: Gun, eye: Eye, spread: number) => {
    aim.fall =
      screen.width > 0 ? placed(fallAt, eye, lay.fall, GUN.up, screen) : null;
    aim.reach = lay.reached;
    aim.spread = spread;
    aim.lob = GUNS[g.kind].lob > 0;
    return aim;
  };
  const crateOf = (eye: Eye, from: Vec3) => {
    let best = Infinity,
      x = 0,
      y = 0;
    for (const l of state.loot().pieces) {
      const d = distance(from, l.at);
      if (d >= best) continue;
      const p = placed(crateAt, eye, l.at, 0, screen);
      if (!p || p.x < 0 || p.y < 0 || p.x > screen.width || p.y > screen.height)
        continue;
      best = d;
      x = p.x;
      y = p.y;
    }
    if (best === Infinity) return null;
    crateAt.x = x;
    crateAt.y = y;
    return crateAt;
  };
  const nextOf = (next: { center: Vec3; radius: number }) => {
    closesTo.center = next.center;
    closesTo.radius = Math.round(next.radius * R);
    return closesTo;
  };
  const dealer = (d: Deed) =>
    d.kind === 'struck' && d.ship === PLAYER_SHIP && !d.ram && d.by !== d.ship
      ? (state.vessel(d.by)?.ship.at ?? null)
      : null;
  const momentsOf = createMoments(dealer);
  const aimed = (v: Vessel, c: Crew): Laying =>
    laid(v, c.gun, lens.sight(), state.marks(v.id), {
      seed: 0,
      depth: ground.depth,
      spread: 0,
      cone: c.values.assistCone,
      rises: ground.rises,
    });

  return (on: Watching, width = 0, height = 0): Status => {
    const c = state.crew(PLAYER),
      v = state.mine(),
      s = state.storm(on.between),
      g = c.gun,
      eye = lens.eye();
    screen.width = width;
    screen.height = height;
    const lay = v && on.steering ? aimed(v, c) : null;
    const off =
        lay && v
          ? distance(v.ship.at, lay.fall) *
            spreadOf(g.kind, c.values.spreadFactor)
          : 0,
      seen = lay ? far(eye, lay.fall) : 1;
    const radius = Math.round(s.radius * R);
    if (radius !== calm.radius || moved(s.center, calm.center))
      calm = { center: s.center, radius };
    const watched =
      on.watch !== PLAYER || sunk(c.health)
        ? (state.vessel(on.watch)?.ship ?? state.sinking(on.watch))
        : null;
    report.at = watched?.at ?? v?.ship.at ?? normalize(on.last.position);
    report.heading = watched?.heading ?? v?.ship.heading ?? on.last.forward;
    report.facing = lens.axes().ahead;
    report.arriving =
      on.arrival === null
        ? 0
        : Math.max(0, 1 - on.arrival / ARRIVAL_CAMERA.seconds);
    const w = (watched ? state.crew(on.watch) : c) ?? c;
    report.hull = w.health.hull;
    report.top = w.values.topSpeed;
    report.hullMax = w.health.most;
    report.shield = w.health.shield;
    report.gun = inHandOf(g, c, lay?.target != null);
    report.afloat = state.alive().length;
    report.sunk = sunk(c.health);
    report.sea = report.sunk ? 0 : calmShare(state.teamShare(PLAYER), s);
    report.refilling =
      !sunk(w.health) &&
      w.health.shield < SHIELD.most &&
      regainRate(calmShare(state.teamShare(w.id), s), w.values.shieldRate) > 0;
    report.storm = Number.isFinite(s.secondsToNext) ? s.secondsToNext : 0;
    report.closing = s.closing;
    report.final = s.final;
    report.eye = calm;
    report.next =
      !s.final && (s.closing || s.next.radius < s.radius)
        ? nextOf(s.next)
        : null;
    report.outside = v ? Math.max(0, -toEdge(v.ship.at, s)) : 0;
    report.cut = c.cut > 0;
    report.crate = v && screen.width > 0 ? crateOf(eye, v.ship.at) : null;
    const spread =
      (off * height) /
      (2 * Math.max(1, seen) * Math.tan((eye.fov * Math.PI) / 360));
    report.reticle = lay && g ? reticleOf(lay, g, eye, spread) : null;
    report.moments = momentsOf(state.deeds(), eye, screen);
    report.race = state.race(PLAYER);
    return report;
  };
}
