import type { Sea } from '../render/snapshot.ts';
import type { Vec3 } from '../math/sphere.ts';

type Changes = Sea['changes'];

interface Claims {
  readonly owner: Sea['owner'];
  readonly ships: number;
  changes(): Changes;
  last(): number;
}

export interface Held {
  readonly sea: Readonly<Sea>;
  readonly raw: Changes;
}

const timed = (changes: Changes, offset: number): Changes =>
  offset === 0
    ? changes
    : changes.map((c) => ({ ...c, time: c.time + offset }));

export function held(
  was: Held | null,
  territory: Claims,
  generation: number,
  colors: readonly Vec3[],
  offset = 0
): Held {
  const raw = territory.changes(),
    seq = territory.last(),
    owner = territory.owner;
  if (!was || was.sea.generation !== generation)
    return {
      raw,
      sea: {
        generation,
        owner,
        seq,
        changes: timed(raw, offset),
        colors: colors.slice(0, territory.ships),
      },
    };
  if (raw === was.raw && seq === was.sea.seq && owner === was.sea.owner)
    return was;
  return {
    raw,
    sea: {
      ...was.sea,
      owner,
      seq,
      changes: raw === was.raw ? was.sea.changes : timed(raw, offset),
    },
  };
}
