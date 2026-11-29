import type { Screen } from '../play/status.ts';

export type Paused = 'playing' | 'paused' | 'settings';

export type SeaPhase = 'sailing' | 'sunk' | 'watching' | 'settling' | 'over';

export const pausable = (phase: SeaPhase): boolean =>
  phase === 'sailing' || phase === 'sunk' || phase === 'watching';

export function seaScreen(
  phase: SeaPhase,
  o: { offered: boolean; paused: Paused }
): Screen {
  if (o.paused === 'settings') return 'settings';
  if (phase === 'sailing') return 'match';
  if (phase === 'watching') return 'spectate';
  if (phase === 'sunk' && !o.offered) return 'sinking';
  return 'sunk';
}

export function teamWon(
  ships: readonly { place: number }[],
  teams: readonly number[],
  own: number
): boolean {
  const first = ships.findIndex((s) => s.place === 1);
  return first >= 0 && teams[first] === teams[own];
}
