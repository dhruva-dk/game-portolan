import { R, bearingAt, scale, type Vec3 } from '../math/sphere.ts';
import { PLAYER } from '../sim/match.ts';
import type { ShipPose } from '../sim/pose.ts';
import type { Helm, ShipState } from '../sim/ship.ts';
import type { Ending } from './ending-camera.ts';
import { UNPRESSED, pressed, sent, stepped, type Pressed } from './orders.ts';
import { IDLE, type Thumbs } from './player.ts';

export interface View {
  watch: number;
  hands: boolean;
  look: boolean;
  end: Ending | null;
}

export interface DebugDamage {
  wear: 0 | 1 | 2;
}

export interface GameState {
  readonly down: Pressed;
  readonly between: number;
  readonly view: View;
  readonly ended: number;
  readonly last: ShipPose;
  readonly arrival: number | null;
  readonly held: ((s: ShipState) => Helm) | null;
  readonly anchored: boolean;
  readonly answered: number;
  readonly debugDamage: DebugDamage | null;
}

const AT_HELM = (): View => ({
  watch: PLAYER,
  hands: true,
  look: true,
  end: null,
});

export const gameStateAt = (start: {
  at: Vec3;
  bearing: number;
}): GameState => ({
  down: UNPRESSED,
  between: 0,
  view: AT_HELM(),
  ended: 0,
  last: {
    position: scale(start.at, R),
    forward: bearingAt(start.at, start.bearing),
    up: start.at,
  },
  arrival: null,
  held: null,
  anchored: false,
  answered: 0,
  debugDamage: null,
});

export const restarted = (
  g: GameState,
  pose: ShipPose,
  anchored: boolean,
  lastDeed: number | undefined
): GameState => ({
  ...g,
  view: AT_HELM(),
  ended: 0,
  anchored,
  answered: lastDeed ?? g.answered,
  held: null,
  arrival: null,
  last: pose,
});

export const launched = (g: GameState): GameState => ({ ...g, arrival: 0 });

export const steering = (g: GameState): boolean =>
  g.view.hands && !g.anchored && g.arrival === null;

export const handsIn = (g: GameState, read: Thumbs): Thumbs =>
  steering(g) ? read : IDLE;

export const touched = (g: GameState, hands: Thumbs): GameState => ({
  ...g,
  held: hands.stick || hands.look.held ? null : g.held,
  down: pressed(g.down, hands),
});

export const answered = (g: GameState, seq: number): GameState => ({
  ...g,
  answered: seq,
});

export const unanswering = (g: GameState): boolean =>
  g.anchored || g.arrival !== null;

export const handed = (g: GameState): GameState => ({
  ...g,
  down: sent(g.down),
});

export const steppedTo = (
  g: GameState,
  steps: number,
  between: number,
  pose: ShipPose | null
): GameState => ({
  ...g,
  down: stepped(g.down, steps),
  between,
  last: pose ?? g.last,
});

export const lookFrom = (g: GameState, read: Thumbs, hands: Thumbs) =>
  g.view.look && g.arrival === null ? read.look : hands.look;

export const endedBy = (g: GameState, dt: number): GameState => ({
  ...g,
  ended: g.ended + dt,
});

export const arrivedBy = (g: GameState, dt: number): GameState =>
  g.arrival === null ? g : { ...g, arrival: g.arrival + dt };

export const arrived = (g: GameState): GameState => ({ ...g, arrival: null });

export const viewed = (g: GameState, next: View): GameState => ({
  ...g,
  ended: next.end !== g.view.end ? 0 : g.ended,
  view: next,
});

export const withHeldHelm = (
  g: GameState,
  helm: (s: ShipState) => Helm
): GameState => ({ ...g, held: helm });

export const withDebugDamage = (
  g: GameState,
  debugDamage: DebugDamage | null
): GameState => ({ ...g, debugDamage });
