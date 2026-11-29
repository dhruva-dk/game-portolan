import { blendPose, STEP } from '../sim/engine.ts';
import { PLAYER } from '../sim/match.ts';
import type { ShipPose } from '../sim/pose.ts';
import { byIdOf, changesOf, lastChange, wearOf } from '../sim/read.ts';
import type { BallDraw, Blast, Sea, ShipDraw } from '../render/snapshot.ts';
import { add, scale } from '../math/sphere.ts';
import type { Deed } from './deed.ts';
import { armedWith, ballsDrawn, shipsDrawn, slotOf } from './draw-list.ts';
import { held } from './territory-changes.ts';
import { drawWrecks, wreckPose } from './wrecks.ts';
import { drawTeammate } from './teammate.ts';
import { clock } from './match-clock.ts';
import type { PlayState } from './matches.ts';

export function drawn(p: PlayState, between: number): readonly ShipDraw[] {
  const { parts, drawing } = p,
    v = p.match.view,
    now = clock(p, between),
    crews = byIdOf(p.crewIndex, v.crews()),
    fleet = v.vessels(),
    fitted = parts.dressing.fitted;
  let n = 0;
  for (let i = 0; i < fleet.length; i++) {
    const { id, ship, shove } = fleet[i],
      a = v.poses(id),
      look = parts.dressing.looks.get(id),
      c = crews.get(id);
    if (!a || !look) continue;
    const d = slotOf(drawing, n++, id, look, true);
    blendPose(a.before, a.after, between, d.pose);
    add(scale(ship.heading, ship.speed, d.velocity), shove, 1, d.velocity);
    if (c)
      d.gun = armedWith(
        d,
        parts.anchored && id === PLAYER && fitted ? fitted : c.gun,
        v.aim(id) ?? ship.heading
      );
    if (c) d.wear = wearOf(c.health);
  }
  n = drawWrecks(parts.wrecks, now, n, (k, id, look) =>
    slotOf(drawing, k, id, look, false)
  );
  n = drawTeammate(parts.teammate, n, between, (k, id, look) =>
    slotOf(drawing, k, id, look, true)
  );
  return shipsDrawn(drawing, n);
}

export function poseOf(
  p: PlayState,
  id: number,
  between: number
): ShipPose | null {
  const a = p.match.view.poses(id);
  if (a) return blendPose(a.before, a.after, between);
  return wreckPose(p.parts.wrecks, id, clock(p, between));
}

export const balls = (p: PlayState, between: number): readonly BallDraw[] =>
  ballsDrawn(p.drawing, p.match.view.balls(), (between - 1) * STEP);

export const blasts = (p: PlayState): readonly Blast[] => p.parts.log.blasts;

export const deeds = (p: PlayState): readonly Deed[] => p.parts.log.deeds;

export function seaHeld(p: PlayState): PlayState {
  const territory = p.match.view.territory();
  if (!territory) return p;
  const { parts } = p,
    kept = held(
      parts.territorial,
      {
        owner: territory.owner,
        ships: territory.ships,
        changes: changesOf(territory),
        last: lastChange(territory),
      },
      parts.generation,
      parts.dressing.colors,
      p.offset
    );
  return kept === parts.territorial
    ? p
    : { ...p, parts: { ...parts, territorial: kept } };
}

export const seaOf = (p: PlayState): Sea | undefined =>
  p.match.view.territory() ? p.parts.territorial?.sea : undefined;
