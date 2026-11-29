import { KEEP } from './tuning.ts';
export const PLACES = 4;
export const CLOTH_REACH = 130;
export const SETTLE = 1,
  FADE = 1.5;

export interface Place {
  ship: number;
  age: number;
  share: number;
  fresh: boolean;
}

function holds(places: readonly (Place | null)[], i: number): boolean {
  for (let k = 0; k < PLACES; k++) if (places[k]?.ship === i) return true;
  return false;
}

function among(wanted: Int32Array, i: number, n: number): boolean {
  for (let w = 0; w < n; w++) if (wanted[w] === i) return true;
  return false;
}

export function assignPlaces(
  places: (Place | null)[],
  meters: ArrayLike<number>,
  own: number,
  dt: number
): (Place | null)[] {
  const wanted = new Int32Array(PLACES);
  let n = 0;
  for (; n < PLACES; n++) {
    let best = -1,
      bestRank = Infinity;
    for (let i = 0; i < meters.length; i++) {
      if ((i !== own && !(meters[i] < CLOTH_REACH)) || among(wanted, i, n))
        continue;
      const rank = i === own ? -1 : meters[i] / (holds(places, i) ? KEEP : 1);
      if (rank < bestRank) {
        best = i;
        bestRank = rank;
      }
    }
    if (best < 0) break;
    wanted[n] = best;
  }
  for (let k = 0; k < PLACES; k++) {
    const b = places[k];
    if (!b) continue;
    b.age += dt;
    b.fresh = false;
    if (among(wanted, b.ship, n)) {
      if (b.age > SETTLE) b.share = Math.min(1, b.share + dt / FADE);
    } else {
      b.share -= dt / FADE;
      if (b.share <= 0) places[k] = null;
    }
  }
  for (let w = 0; w < n; w++) {
    if (holds(places, wanted[w])) continue;
    const free = places.indexOf(null);
    if (free < 0) break;
    places[free] = { ship: wanted[w], age: 0, share: 0, fresh: true };
  }
  return places;
}
