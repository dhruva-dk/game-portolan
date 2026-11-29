import type { SeaFacts } from '../career/guide/sea.ts';
import { SMOKE } from '../sim/tuning.ts';
import {
  GUST_NOTCH,
  PLAYER_SHIP,
  type Kit,
  type Status,
} from '../play/status.ts';

export const GUIDE_AT_SEA = { near: 150 } as const;

export interface Around {
  live: boolean;
  rival: number | null;
  offered: boolean;
  watching: boolean;
  refused: boolean;
  clock: number;
}

const ours = (m: Status['moments'][number]) => m.ship === PLAYER_SHIP;

export function createSeaFacts() {
  let since: number | null = null,
    heard = 0,
    sea = 0,
    near = false,
    locked = false,
    looped = false,
    took = false,
    struck = false,
    healing = false,
    rare = false,
    closing = false,
    wiped = false,
    wide = false,
    aground = false,
    rammed = false;
  return (now: Status & Kit, around: Around): SeaFacts => {
    const begun = around.live && !now.sunk;
    if (begun && since === null) since = around.clock;
    for (const m of now.moments) {
      if (m.seq <= heard) continue;
      heard = m.seq;
      if (!begun) continue;
      took ||= m.kind === 'took' && ours(m);
      struck ||= m.kind === 'struck' && ours(m) && !m.ram;
      rammed ||=
        m.kind === 'struck' && m.ram && (ours(m) || m.by === PLAYER_SHIP);
      aground ||= m.kind === 'fell' && m.land && ours(m);
      wide ||= m.kind === 'fired' && ours(m) && now.reticle?.reach === false;
    }
    if (begun) {
      near ||= around.rival !== null && around.rival <= GUIDE_AT_SEA.near;
      locked ||= !!now.gun?.locked;
      looped ||= now.sea > 0;
      healing ||= now.using !== null;
      rare ||= now.heals.some((h) => h !== null && h !== 'common');
      wiped ||= closing && now.sea < sea;
      closing ||= now.closing;
    }
    sea = now.sea;
    return {
      live: begun && now.arriving <= 0,
      sunk: now.sunk,
      offered: around.offered,
      watching: around.watching,
      time: since === null ? 0 : around.clock - since,
      near,
      locked,
      sprint: now.gust >= GUST_NOTCH,
      refused: around.refused,
      looped,
      crate: now.crate !== null,
      took,
      struck,
      healing,
      rare,
      closing,
      final: now.final,
      outside: now.outside > 0,
      wiped,
      wide,
      aground,
      smoking: now.hullMax > 0 && now.hull < SMOKE.light * now.hullMax,
      rammed,
      cut: now.cut,
    };
  };
}
