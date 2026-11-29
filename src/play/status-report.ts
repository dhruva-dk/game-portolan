import { ARRIVAL_CAMERA } from './tuning.ts';
import { R, distance, normalize, type Vec3 } from '../math/sphere.ts';
import { PLAYER } from '../sim/match.ts';
import type { ShipPose } from '../sim/pose.ts';
import {
  calmShare,
  type Crew,
  type Gun,
  laid,
  type Laying,
  regainRate,
  reloadOf,
  type Sight,
  spreadOf,
  sunk,
  toEdge,
  type Vessel,
} from '../sim/read.ts';
import { GUN, GUNS, SHIELD } from '../sim/tuning.ts';
import type { Rise } from '../planet/land/planet.ts';
import type { Eye } from '../render/snapshot.ts';
import type { Deed } from './deed.ts';
import { PLAYER_SHIP, type Status } from './status.ts';
import { momentsAt, momentsOf, type Moments } from './moments.ts';
import { placed, type Point, type View } from './projection.ts';
import type { PlayState } from './matches.ts';
import {
  alive,
  crew,
  loot,
  marks,
  mine,
  race,
  sinking,
  storm,
  teamShare,
  vessel,
} from './match-reads.ts';
import { deeds } from './match-draw.ts';
import { halfAngleTan } from '../math/turn.ts';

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

type Calm = { center: Vec3; radius: number };

export interface StatusReport {
  readonly ground: Ground;
  readonly lens: Lens;
  readonly report: Status;
  readonly holding: NonNullable<Status['gun']>;
  readonly aim: NonNullable<Status['reticle']>;
  readonly fallAt: Point;
  readonly crateAt: Point;
  readonly screen: View;
  readonly closesTo: Calm;
  readonly moments: Moments;
  calm: Calm;
}

export function statusReportOf(
  start: { at: Vec3 },
  idle: { topSpeed: number; hullPoints: number },
  ground: Ground,
  lens: Lens
): StatusReport {
  const calm: Calm = { center: [0, 0, 1], radius: -1 };
  return {
    ground,
    lens,
    report: {
      at: start.at,
      heading: start.at,
      facing: start.at,
      arriving: 0,
      top: idle.topSpeed,
      hull: 0,
      hullMax: idle.hullPoints,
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
    },
    holding: {
      kind: 'cannon',
      rounds: 0,
      ready: 1,
      charge: null,
      locked: false,
    },
    aim: { fall: null, reach: false, spread: 0, lob: false },
    fallAt: { x: 0, y: 0 },
    crateAt: { x: 0, y: 0 },
    screen: { width: 0, height: 0 },
    closesTo: { center: start.at, radius: 0 },
    moments: momentsOf(),
    calm,
  };
}

function inHandOf(sr: StatusReport, g: Gun, c: Crew, locked: boolean) {
  const { holding } = sr;
  holding.kind = g.kind;
  holding.rounds = g.rounds;
  holding.ready = reloading(g, c) ?? 1;
  holding.charge = g.windup > 0 ? 1 - g.windup / GUNS[g.kind].windup : null;
  holding.locked = locked;
  return holding;
}

function reticleOf(
  sr: StatusReport,
  lay: Laying,
  g: Gun,
  eye: Eye,
  spread: number
) {
  const { aim, screen } = sr;
  aim.fall =
    screen.width > 0 ? placed(sr.fallAt, eye, lay.fall, GUN.up, screen) : null;
  aim.reach = lay.reached;
  aim.spread = spread;
  aim.lob = GUNS[g.kind].lob > 0;
  return aim;
}

const dealtBy = (p: PlayState, d: Deed) =>
  d.kind === 'struck' && d.ship === PLAYER_SHIP && !d.ram && d.by !== d.ship
    ? (vessel(p, d.by)?.ship.at ?? null)
    : null;

function crateOf(sr: StatusReport, p: PlayState, eye: Eye, from: Vec3) {
  const { crateAt, screen } = sr;
  let best = Infinity,
    x = 0,
    y = 0;
  for (const l of loot(p).pieces) {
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
}

function nextOf(sr: StatusReport, next: Calm) {
  sr.closesTo.center = next.center;
  sr.closesTo.radius = Math.round(next.radius * R);
  return sr.closesTo;
}

const aimed = (sr: StatusReport, p: PlayState, v: Vessel, c: Crew): Laying =>
  laid(v, c.gun, sr.lens.sight(), marks(p, v.id), {
    seed: 0,
    depth: sr.ground.depth,
    spread: 0,
    cone: c.values.assistCone,
    rises: sr.ground.rises,
  });

export function statusAt(
  sr: StatusReport,
  p: PlayState,
  on: Watching,
  width = 0,
  height = 0
): Status {
  const { lens, report, screen } = sr;
  const c = crew(p, PLAYER),
    v = mine(p),
    s = storm(p, on.between),
    g = c.gun,
    eye = lens.eye();
  screen.width = width;
  screen.height = height;
  const lay = v && on.steering ? aimed(sr, p, v, c) : null;
  const off =
      lay && v
        ? distance(v.ship.at, lay.fall) *
          spreadOf(g.kind, c.values.spreadFactor)
        : 0,
    seen = lay ? far(eye, lay.fall) : 1;
  const radius = Math.round(s.radius * R);
  if (radius !== sr.calm.radius || moved(s.center, sr.calm.center))
    sr.calm = { center: s.center, radius };
  const watched =
    on.watch !== PLAYER || sunk(c.health)
      ? (vessel(p, on.watch)?.ship ?? sinking(p, on.watch))
      : null;
  report.at = watched?.at ?? v?.ship.at ?? normalize(on.last.position);
  report.heading = watched?.heading ?? v?.ship.heading ?? on.last.forward;
  report.facing = lens.axes().ahead;
  report.arriving =
    on.arrival === null
      ? 0
      : Math.max(0, 1 - on.arrival / ARRIVAL_CAMERA.seconds);
  const w = (watched ? crew(p, on.watch) : c) ?? c;
  report.hull = w.health.hull;
  report.top = w.values.topSpeed;
  report.hullMax = w.health.most;
  report.shield = w.health.shield;
  report.gun = inHandOf(sr, g, c, lay?.target != null);
  report.afloat = alive(p).length;
  report.sunk = sunk(c.health);
  report.sea = report.sunk ? 0 : calmShare(teamShare(p, PLAYER), s);
  report.refilling =
    !sunk(w.health) &&
    w.health.shield < SHIELD.most &&
    regainRate(calmShare(teamShare(p, w.id), s), w.values.shieldRate) > 0;
  report.storm = Number.isFinite(s.secondsToNext) ? s.secondsToNext : 0;
  report.closing = s.closing;
  report.final = s.final;
  report.eye = sr.calm;
  report.next =
    !s.final && (s.closing || s.next.radius < s.radius)
      ? nextOf(sr, s.next)
      : null;
  report.outside = v ? Math.max(0, -toEdge(v.ship.at, s)) : 0;
  report.cut = c.cut > 0;
  report.crate = v && screen.width > 0 ? crateOf(sr, p, eye, v.ship.at) : null;
  const spread =
    (off * height) / (2 * Math.max(1, seen) * halfAngleTan(eye.fov));
  report.reticle = lay && g ? reticleOf(sr, lay, g, eye, spread) : null;
  report.moments = momentsAt(sr.moments, deeds(p), eye, screen, (d) =>
    dealtBy(p, d)
  );
  report.race = race(p, PLAYER);
  return report;
}
