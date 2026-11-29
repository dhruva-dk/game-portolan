import { STEER } from './tuning.ts';
import { STRIDE } from '../../math/random.ts';
import {
  add,
  apart,
  along,
  distance,
  dot,
  length,
  normalize,
  scale,
  toward,
  transport,
  type Vec3,
} from '../../math/sphere.ts';
import { gap } from '../collision.ts';
import { RAM, SHIP } from '../tuning.ts';
import { offCourse, turned, type Helm } from '../ship.ts';
import { aground } from '../grounding.ts';
import {
  between,
  open,
  rotate,
  unitHash,
  velocity,
  type Ctx,
} from './context.ts';
import type { Way } from './path.ts';

const FAN_LOW = 7;
const FAN_HIGH = 8;
const FAN_SPLIT = 8;

export interface SteerMemory {
  avoid: number;
  backT: number;
  stuckT: number;
  strafe: number;
  was: Vec3;
  side: number;
  head: Vec3;
  sideT: number;
  blocked: number;
}

export const steerMemory = (at: Vec3): SteerMemory => ({
  avoid: 0,
  backT: 0,
  stuckT: 0,
  strafe: 1,
  was: at,
  side: 0,
  head: [0, 0, 0],
  sideT: 0,
  blocked: 0,
});

const probe = (c: Ctx, a: number, ahead: number) =>
  open(
    c,
    along(c.own.ship.at, rotate(c.own.ship.at, c.own.ship.heading, a), ahead).p
  );

export function deepest(c: Ctx): number {
  const { at, heading } = c.own.ship;
  let best = 0,
    low = Infinity;
  for (let k = -FAN_LOW; k <= FAN_HIGH; k++) {
    const t = rotate(at, heading, (k * Math.PI) / FAN_SPLIT);
    let top = -Infinity,
      end = 0;
    for (
      let s = STEER.soundFrom;
      s <= c.b.steering.sound;
      s += STEER.soundEvery
    )
      top = Math.max(top, (end = -c.sea.depth(along(at, t, s).p)));
    const score = top + STEER.endWeight * end;
    if (score < low) [low, best] = [score, (k * Math.PI) / FAN_SPLIT];
  }
  return best;
}

export function steer(
  c: Ctx,
  way: Way,
  dt: number
): { helm: Helm; lost: boolean } {
  const { m } = c,
    ship = c.own.ship,
    { want, distance: toD } = way;
  const order = (turn: number, throttle: number): Helm => ({
    course: turned(
      ship,
      Math.max(-STEER.mostTurn, Math.min(STEER.mostTurn, turn))
    ),
    throttle,
  });
  let turn = want ? offCourse(ship, want) : 0;
  const course = turn;
  const ahead = Math.min(c.b.steering.feel + ship.speed, toD);
  if (
    want &&
    !open(
      c,
      along(ship.at, normalize(add(want, ship.at, -dot(want, ship.at))), ahead)
        .p
    )
  ) {
    const port = probe(
        c,
        c.b.steering.side,
        c.b.steering.feelSide + ship.speed
      ),
      starboard = probe(
        c,
        -c.b.steering.side,
        c.b.steering.feelSide + ship.speed
      );
    let way = Math.sign(m.avoid);
    if (way === 0 || (way > 0 ? !port && starboard : !starboard && port)) {
      way =
        port !== starboard ? (port ? 1 : -1) : port ? 0 : turn >= 0 ? 1 : -1;
    }
    if (way !== 0) {
      turn = way * (port !== starboard ? c.b.steering.firm : c.b.steering.hard);
      m.avoid = way * c.b.steering.avoid;
    }
  } else if (m.avoid !== 0) {
    if (Math.sign(turn) !== Math.sign(m.avoid))
      turn = Math.sign(m.avoid) * c.b.steering.firm;
    m.avoid =
      m.avoid > 0 ? Math.max(0, m.avoid - dt) : Math.min(0, m.avoid + dt);
  }
  const answered = answer(c, way.foe);
  if (answered !== null) turn = answered;
  const easy =
    way.pace === 'gently' && toD < c.b.steering.near ? c.b.steering.gently : 1;
  const off = Math.abs(course),
    r =
      toD /
      (2 * (off > Math.PI / 2 ? 1 : Math.max(STEER.leastSine, Math.sin(off))));
  const cramped =
    off > c.b.steering.cramp && !probe(c, 0, c.b.steering.feel + ship.speed);
  const tight =
    way.pace === 'ram'
      ? 1
      : cramped
        ? c.b.steering.leastWay
        : Math.max(
            c.b.steering.leastWay,
            Math.min(
              1,
              (c.b.steering.tighten * r * c.own.crew.values.turnRate) /
                c.own.crew.values.topSpeed
            )
          );
  const s = stuck(c, dt, course);
  m.was = ship.at;
  return { helm: s.helm ?? order(turn, Math.min(easy, tight)), lost: s.lost };
}

function answer(c: Ctx, foe: number): number | null {
  const { m, own } = c,
    p = own.ship.at,
    mine = velocity(own);
  for (const o of c.others) {
    if (apart(p, o.ship.at, c.b.steering.threat)) continue;
    const d = distance(p, o.ship.at),
      t = toward(p, o.ship.at);
    if (d > c.b.steering.threat || !t) continue;
    const r = scale(t, d),
      rel = add(transport(velocity(o), o.ship.at, p), mine, -1),
      closing = -dot(t, rel);
    if (
      closing < c.b.steering.closing * RAM.least ||
      (d - SHIP.length / 2) / closing > c.b.steering.warn
    )
      continue;
    const back = toward(o.ship.at, p);
    if (!back || dot(o.ship.heading, back) < Math.cos(c.b.steering.aimed))
      continue;
    const when = -dot(r, rel) / dot(rel, rel);
    if (length(add(r, rel, when)) > c.b.steering.miss) continue;
    const bearing = offCourse(own.ship, t);
    if (o.id === foe && Math.abs(bearing) < STEER.dodgeAhead) continue;
    if (
      unitHash(
        c.seed,
        o.id * STRIDE + Math.floor(m.clock / c.b.steering.warn)
      ) >
      STEER.dodgeHelm + STEER.dodgeHelmGain * c.t.helm
    )
      continue;
    return Math.abs(bearing) < Math.PI / 2
      ? bearing
      : bearing - Math.sign(bearing) * Math.PI;
  }
  return null;
}

function sideOf(c: Ctx, want: number, dt: number): number {
  const { m } = c,
    heading = c.own.ship.heading;
  const s = want === m.blocked ? -want : want;
  if (s !== m.side) {
    [m.side, m.head, m.sideT] = [s, heading, 0];
    return s;
  }
  if (dot(m.head, heading) <= Math.cos(c.b.steering.swing))
    [m.head, m.sideT] = [heading, 0];
  else if ((m.sideT += dt) >= c.b.steering.budge) {
    m.blocked = s;
    [m.side, m.head, m.sideT] = [-s, heading, 0];
  }
  return m.side;
}

function pivoting(c: Ctx, deep: number, dt: number): number {
  const { m } = c,
    heading = c.own.ship.heading,
    want = deep >= 0 ? 1 : -1;
  const wait =
    c.own.ship.turn === 0 ? c.b.steering.budge : c.b.steering.patience;
  if (
    m.side === 0 ||
    (m.blocked === 0 && m.side !== want && Math.abs(deep) <= Math.PI / 2)
  )
    [m.side, m.head, m.sideT, m.blocked] = [want, heading, 0, 0];
  else if (dot(m.head, heading) <= Math.cos(c.b.steering.swing))
    [m.head, m.sideT] = [heading, 0];
  else if ((m.sideT += dt) >= wait)
    [m.blocked, m.side, m.head, m.sideT] =
      m.blocked === 0 ? [m.side, -m.side, heading, 0] : [0, 0, heading, 0];
  return m.side;
}

function stuck(
  c: Ctx,
  dt: number,
  course: number
): { helm: Helm | null; lost: boolean } {
  const { m } = c,
    ship = c.own.ship;
  const order = (
    turn: number,
    lost = false,
    way: number = c.b.steering.slow
  ) => {
    const by = c.others.find((o) => gap(ship, o.ship) < RAM.rearm);
    if (!by)
      return { helm: { course: turned(ship, turn), throttle: way }, lost };
    const clear =
      dot(by.ship.at, ship.heading) > 0 && aground(ship, c.sea.depth);
    return {
      helm: {
        course: turned(
          ship,
          clear ? (turn < 0 ? -1 : 1) * c.b.steering.full : turn
        ),
        throttle: clear ? c.b.steering.slow : 0,
      },
      lost,
    };
  };
  const steady = { helm: null, lost: false };
  if (m.backT > 0) {
    m.backT -= dt;
    return order(sideOf(c, m.strafe, dt) * c.b.steering.full);
  }
  const crawling = distance(m.was, ship.at) < c.b.steering.crawl * dt;
  const held =
    (crawling || m.backT < 0) &&
    !open(
      c,
      along(ship.at, ship.heading, STEER.bowAt * SHIP.length + c.b.steering.bow)
        .p
    );
  if (held && m.backT > -(c.b.steering.wade + c.b.steering.most)) {
    m.backT -= dt;
    if (m.backT > -c.b.steering.wade) return steady;
    const deep = deepest(c),
      first = m.backT + dt > -c.b.steering.wade;
    if (Math.abs(deep) > c.b.steering.pivot) {
      const round = pivoting(c, deep, dt);
      if (round !== 0) {
        if (!first) m.backT += dt;
        return Math.abs(deep) > Math.PI / 2
          ? order(round * Math.abs(deep), first)
          : order(round * c.b.steering.full, first, 0);
      }
      m.backT = -(c.b.steering.wade + c.b.steering.most);
      return order(Math.sign(deep) * c.b.steering.full);
    }
    const turn = Math.max(
      -c.b.steering.full,
      Math.min(c.b.steering.full, 2 * deep)
    );
    const side = sideOf(c, turn >= 0 ? 1 : -1, dt);
    return order(side * turn > 0 ? turn : side * c.b.steering.full, first);
  }
  const gaveUp = m.backT <= -(c.b.steering.wade + c.b.steering.most);
  m.backT = 0;
  if (crawling || gaveUp) m.stuckT += gaveUp ? c.b.steering.stuck : dt;
  else {
    m.stuckT = Math.max(0, m.stuckT - 2 * dt);
    [m.side, m.blocked] = [0, 0];
  }
  if (m.stuckT <= c.b.steering.stuck) return steady;
  m.stuckT = 0;
  const reach = c.b.steering.feelSide + ship.speed,
    port = probe(c, 2 * c.b.steering.side, reach),
    starboard = probe(c, -2 * c.b.steering.side, reach);
  m.strafe = port !== starboard ? (port ? 1 : -1) : course >= 0 ? 1 : -1;
  const round =
    m.strafe * course >= 0 ? Math.abs(course) : 2 * Math.PI - Math.abs(course);
  m.backT = Math.min(
    c.b.steering.most,
    Math.max(
      between(m, c.b.steering.least, c.b.steering.least * STEER.backFor),
      (round - Math.PI + c.b.steering.slack) / c.b.steering.rate
    )
  );
  return order(m.strafe * c.b.steering.full, true);
}
