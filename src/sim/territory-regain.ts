import type { Crew } from './battle.ts';
import { SHIELD } from './tuning.ts';
import { healed } from './health.ts';
import type { Cap } from './storm.ts';

export const calmShare = (share: number, cap: Cap) =>
  cap.radius >= Math.PI
    ? share
    : Math.min(1, share / ((1 - Math.cos(cap.radius)) / 2));

export const regainRate = (share: number, rate: number) =>
  rate * Math.min(1, share / SHIELD.held);

export interface Regained {
  id: number;
  shield: number;
}

export function regain(
  crews: readonly Crew[],
  afloat: readonly number[],
  share: (id: number) => number,
  cap: Cap,
  dt: number
): { crews: Crew[]; regained: Regained[] } {
  const regained: Regained[] = [],
    after: Crew[] = [];
  for (const c of crews) {
    if (!afloat.includes(c.id)) {
      after.push(c);
      continue;
    }
    const rate = regainRate(calmShare(share(c.id), cap), c.values.shieldRate);
    const health = rate <= 0 ? c.health : healed(c.health, rate * dt, 'shield');
    if (health === c.health) {
      after.push(c);
      continue;
    }
    regained.push({ id: c.id, shield: health.shield - c.health.shield });
    after.push({ ...c, health });
  }
  return { crews: after, regained };
}
