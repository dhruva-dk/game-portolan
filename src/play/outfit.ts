import type { GunKind } from '../sim/gun-kinds.ts';
import { PLAYER } from '../sim/match.ts';
import type { Look } from '../render/snapshot.ts';
import type { Vec3 } from '../math/sphere.ts';
import type { Livery } from '../livery/livery.ts';
import { mateAt, redressed } from './teammate.ts';
import { armed, ownLook, repainted, wearing } from './dressing.ts';
import { clock } from './match-clock.ts';
import type { PlayState } from './matches.ts';
import type { PlayParts } from './parts.ts';

const shown = (p: PlayState) =>
  p.parts.anchored && p.match.view.poses(PLAYER) !== null;

const withParts = (p: PlayState, parts: PlayParts): PlayState => ({
  ...p,
  parts,
});

export function inLivery(p: PlayState, l: Livery): PlayState {
  let parts: PlayParts = { ...p.parts, dressing: wearing(p.parts.dressing, l) };
  if (shown(p))
    parts = {
      ...parts,
      dressing: repainted(parts.dressing, PLAYER, ownLook(parts.dressing)),
    };
  return withParts(p, {
    ...parts,
    teammate: redressed(parts.teammate, ownLook(parts.dressing)),
  });
}

export const livery = (p: PlayState): Livery => p.parts.dressing.livery;

export const anchored = (p: PlayState): boolean => p.parts.anchored;

export const withGun = (p: PlayState, kind: GunKind | null): PlayState =>
  withParts(p, { ...p.parts, dressing: armed(p.parts.dressing, kind) });

export function inLook(p: PlayState, look: Look): PlayState {
  let parts = p.parts;
  if (shown(p))
    parts = { ...parts, dressing: repainted(parts.dressing, PLAYER, look) };
  return withParts(p, { ...parts, teammate: redressed(parts.teammate, look) });
}

export function withMate(
  p: PlayState,
  id: number,
  place: { at: Vec3; heading: Vec3 } | null
): PlayState {
  if (!p.parts.anchored || !place)
    return withParts(p, { ...p.parts, teammate: null });
  return withParts(p, {
    ...p.parts,
    teammate: mateAt(
      id,
      place,
      ownLook(p.parts.dressing),
      clock(p, 1),
      p.waters.sea,
      p.idle.topSpeed
    ),
  });
}
