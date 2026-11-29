import { KEPT_FOR } from './tuning.ts';
import type { Cue, Mended, Shot, Splash, Strike, Taken } from '../sim/read.ts';
import type { Blast } from '../render/snapshot.ts';
import type { Deed } from './deed.ts';
import { normalize, type Vec3 } from '../math/sphere.ts';

export interface Done {
  shots: readonly Pick<Shot, 'shooter' | 'gun' | 'dirs' | 'from'>[];
  cues: readonly Cue[];
  splashes: readonly Splash[];
  strikes: readonly Strike[];
  sunk: readonly { id: number; by: number | null; at: Vec3 }[];
  took: readonly Taken[];
  mended: readonly Mended[];
  blew: readonly number[];
  own: Vec3 | null;
}

const AFTER: readonly Cue['kind'][] = ['winding', 'reloading', 'reloaded'];

function cued(
  out: Deed[],
  done: Done,
  kinds: readonly Cue['kind'][],
  me: number,
  next: () => number,
  time: number
) {
  for (const c of done.cues) {
    if (!kinds.includes(c.kind) || (c.kind !== 'winding' && c.ship !== me))
      continue;
    out.push({
      seq: next(),
      time,
      at: c.at,
      ship: c.ship,
      kind: c.kind,
      gun: c.gun,
    });
  }
}

export function deedsOf(
  done: Done,
  me: number,
  next: () => number,
  time: number,
  out: Deed[] = []
): Deed[] {
  for (const s of done.shots)
    out.push({
      seq: next(),
      time,
      at: normalize(s.from),
      ship: s.shooter,
      kind: 'fired',
      gun: s.gun,
    });
  cued(out, done, AFTER, me, next, time);
  for (const s of done.splashes)
    out.push({
      seq: next(),
      time,
      at: s.at,
      ship: s.shooter,
      kind: 'fell',
      land: s.land,
    });
  for (const s of done.strikes) {
    const { shooter: by, shield, hull, broke, ram } = s;
    out.push({
      seq: next(),
      time,
      at: s.at,
      ship: s.struck,
      kind: 'struck',
      by,
      shield,
      hull,
      broke,
      ram,
    });
  }
  for (const s of done.sunk)
    out.push({
      seq: next(),
      time,
      at: s.at,
      ship: s.id,
      kind: 'sank',
      by: s.by,
    });
  for (const t of done.took) {
    if (t.ship !== me) continue;
    out.push({
      seq: next(),
      time,
      at: t.at,
      ship: me,
      kind: 'took',
      heal: t.heal,
      slot: t.slot,
    });
  }
  const own = done.own;
  if (!own) return out;
  for (const m of done.mended)
    if (m.ship === me)
      out.push({
        seq: next(),
        time,
        at: own,
        ship: me,
        kind: 'mended',
        heal: m.heal,
      });
  if (done.blew.includes(me))
    out.push({ seq: next(), time, at: own, ship: me, kind: 'gust' });
  return out;
}

type Fighting = Pick<Done, 'shots' | 'splashes' | 'strikes' | 'sunk'>;

const stale = (list: readonly { time: number }[], cut: number) =>
  list.length > 0 && list[0].time <= cut;

function blastsOf(
  blasts: readonly Blast[],
  done: Fighting,
  time: number
): readonly Blast[] {
  const fresh =
    done.shots.length +
    done.splashes.length +
    done.strikes.length +
    done.sunk.length;
  if (!fresh && !stale(blasts, time - KEPT_FOR.blasts)) return blasts;
  const out: Blast[] = [];
  for (const b of blasts) if (b.time > time - KEPT_FOR.blasts) out.push(b);
  for (const s of done.shots)
    out.push({ kind: 'shot', time, from: s.from, dir: s.dirs[0], gun: s.gun });
  for (const s of done.splashes)
    out.push({ kind: 'splash', time, at: s.at, land: s.land, gun: s.gun });
  for (const s of done.strikes) {
    out.push({
      kind: 'strike',
      time,
      at: s.at,
      ram: s.ram,
      shield: s.hull <= 0 && s.shield > 0,
      broke: s.broke,
    });
  }
  for (const s of done.sunk) out.push({ kind: 'sink', time, at: s.at });
  return out;
}

export function kept(
  deeds: readonly Deed[],
  fresh: readonly Deed[],
  time: number
): readonly Deed[] {
  if (!fresh.length && !stale(deeds, time - KEPT_FOR.deeds)) return deeds;
  const out: Deed[] = [];
  for (const d of deeds) if (d.time > time - KEPT_FOR.deeds) out.push(d);
  for (const d of fresh) out.push(d);
  return out;
}

export interface Log {
  readonly deeds: readonly Deed[];
  readonly blasts: readonly Blast[];
  readonly seq: number;
  readonly sunk: Done['sunk'];
}

export const NO_LOG: Log = { deeds: [], blasts: [], seq: 0, sunk: [] };

export const sankNoted = (
  log: Log,
  id: number,
  by: number | null,
  at: Vec3
): Log => ({ ...log, sunk: [...log.sunk, { id, by, at }] });

export function logged(
  log: Log,
  me: number,
  fought: Pick<Done, 'shots' | 'splashes' | 'strikes' | 'cues'>,
  asked: Pick<Done, 'blew'>,
  stored: Pick<Done, 'took' | 'mended'>,
  own: Vec3 | null,
  time: number
): Log {
  let seq = log.seq;
  const done: Done = {
    shots: fought.shots,
    splashes: fought.splashes,
    strikes: fought.strikes,
    cues: fought.cues,
    sunk: log.sunk,
    took: stored.took,
    mended: stored.mended,
    blew: asked.blew,
    own,
  };
  const deeds = kept(
    log.deeds,
    deedsOf(done, me, () => ++seq, time),
    time
  );
  return {
    deeds,
    blasts: blastsOf(log.blasts, done, time),
    seq,
    sunk: log.sunk.length ? [] : log.sunk,
  };
}

export const unblasted = (log: Log): Log => ({ ...log, blasts: [] });

export const NOTHING_DONE = {
  shots: [],
  splashes: [],
  strikes: [],
  cues: [],
  took: [],
  mended: [],
  blew: [],
} as const;
