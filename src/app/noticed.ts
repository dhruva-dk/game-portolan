import type { SeaFacts } from '../career/uncle/sea.ts';
import { PLAYER_SHIP, type Kit, type Status } from '../play/player.ts';

export const UNCLE_AT_SEA = { near: 150 } as const;

export interface Around {
  live: boolean;
  rival: number | null;
  offered: boolean;
}

export function createSeaFacts() {
  let near = false,
    hit = false,
    closing = false;
  return (now: Status & Kit, around: Around): SeaFacts => {
    const begun = around.live && !now.sunk;
    near ||= around.rival !== null && around.rival <= UNCLE_AT_SEA.near;
    hit ||=
      begun &&
      now.moments.some((m) => m.kind === 'took' && m.ship === PLAYER_SHIP);
    closing ||= begun && now.closing;
    return {
      live: begun && now.arriving <= 0,
      sunk: now.sunk,
      near,
      gust: now.gust,
      hit,
      sea: now.sea,
      closing,
      offered: around.offered,
    };
  };
}
