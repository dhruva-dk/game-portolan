import type { SeaFacts } from '../career/guide/sea.ts';
import { SMOKE } from '../sim/tuning.ts';
import {
  GUST_NOTCH,
  PLAYER_SHIP,
  type Kit,
  type Status,
} from '../play/status.ts';
import { hold, type Clocked } from '../ui/base/hold.ts';

export const GUIDE_AT_SEA = { near: 150 } as const;

export interface Around {
  live: boolean;
  rival: number | null;
  offered: boolean;
  watching: boolean;
  refused: boolean;
  clock: number;
}

export interface Seen {
  readonly since: number | null;
  readonly heard: number;
  readonly sea: number;
  readonly near: boolean;
  readonly locked: boolean;
  readonly looped: boolean;
  readonly took: boolean;
  readonly struck: boolean;
  readonly healing: boolean;
  readonly rare: boolean;
  readonly closing: boolean;
  readonly wiped: boolean;
  readonly wide: boolean;
  readonly aground: boolean;
  readonly rammed: boolean;
}

export const unseen: Seen = {
  since: null,
  heard: 0,
  sea: 0,
  near: false,
  locked: false,
  looped: false,
  took: false,
  struck: false,
  healing: false,
  rare: false,
  closing: false,
  wiped: false,
  wide: false,
  aground: false,
  rammed: false,
};

export type SeenEvent = {
  readonly type: 'Heard';
  readonly now: Status & Kit;
  readonly around: Around;
};

const ours = (m: Status['moments'][number]) => m.ship === PLAYER_SHIP;

function momentsOf(s: Seen, now: Status & Kit, begun: boolean): Seen {
  return now.moments.reduce<Seen>((k, m) => {
    if (m.seq <= k.heard) return k;
    if (!begun) return { ...k, heard: m.seq };
    return {
      ...k,
      heard: m.seq,
      took: k.took || (m.kind === 'took' && ours(m)),
      struck: k.struck || (m.kind === 'struck' && ours(m) && !m.ram),
      rammed:
        k.rammed ||
        (m.kind === 'struck' && m.ram && (ours(m) || m.by === PLAYER_SHIP)),
      aground: k.aground || (m.kind === 'fell' && m.land && ours(m)),
      wide:
        k.wide ||
        (m.kind === 'fired' && ours(m) && now.reticle?.reach === false),
    };
  }, s);
}

export function seenAtSea(s: Seen, e: SeenEvent | Clocked): Seen {
  if (e.type !== 'Heard') return s;
  const { now, around } = e,
    begun = around.live && !now.sunk,
    since = begun && s.since === null ? around.clock : s.since,
    k = momentsOf(s, now, begun);
  if (!begun) return { ...k, since, sea: now.sea };
  return {
    ...k,
    since,
    sea: now.sea,
    near:
      k.near || (around.rival !== null && around.rival <= GUIDE_AT_SEA.near),
    locked: k.locked || !!now.gun?.locked,
    looped: k.looped || now.sea > 0,
    healing: k.healing || now.using !== null,
    rare: k.rare || now.heals.some((h) => h !== null && h !== 'common'),
    wiped: k.wiped || (k.closing && now.sea < k.sea),
    closing: k.closing || now.closing,
  };
}

export function factsAtSea(
  s: Seen,
  now: Status & Kit,
  around: Around
): SeaFacts {
  const begun = around.live && !now.sunk;
  return {
    live: begun && now.arriving <= 0,
    sunk: now.sunk,
    offered: around.offered,
    watching: around.watching,
    time: s.since === null ? 0 : around.clock - s.since,
    near: s.near,
    locked: s.locked,
    sprint: now.gust >= GUST_NOTCH,
    refused: around.refused,
    looped: s.looped,
    crate: now.crate !== null,
    took: s.took,
    struck: s.struck,
    healing: s.healing,
    rare: s.rare,
    closing: s.closing,
    final: now.final,
    outside: now.outside > 0,
    wiped: s.wiped,
    wide: s.wide,
    aground: s.aground,
    smoking: now.hullMax > 0 && now.hull < SMOKE.light * now.hullMax,
    rammed: s.rammed,
    cut: now.cut,
  };
}

export function createSeaFacts(): (
  now: Status & Kit,
  around: Around
) => SeaFacts {
  const held = hold<Seen, SeenEvent>(unseen, seenAtSea, () => undefined);
  return (now, around) => {
    held.send({ type: 'Heard', now, around });
    return factsAtSea(held.state, now, around);
  };
}
