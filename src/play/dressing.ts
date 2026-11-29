import { EMBLEMS, LIVERY, type Livery } from '../livery/livery.ts';
import type { Vec3 } from '../math/sphere.ts';
import type { GunKind } from '../sim/gun-kinds.ts';
import type { MatchSetup } from '../sim/setup.ts';
import type { Look } from '../render/snapshot.ts';
import { lookOf, checkedLivery } from './livery-look.ts';

export function createDressing() {
  const looks = new Map<number, Look>(),
    colors: Vec3[] = [];
  let livery: Livery = LIVERY,
    fitted: { kind: GunKind } | null = null;
  const dress = (id: number, look: Look) => {
    looks.set(id, look);
    colors[id] = look.sail;
  };
  return {
    colors: (): readonly Vec3[] => colors,
    clear() {
      looks.clear();
      colors.length = 0;
    },
    dress,
    dressFleet(
      setup: MatchSetup,
      liveries: readonly Livery[],
      fleet: readonly { id: number }[]
    ) {
      for (const { id } of fleet)
        dress(
          id,
          lookOf(
            liveries[setup.ships[id].team] ?? LIVERY,
            setup.ships[id].team % EMBLEMS
          )
        );
    },
    lookOf: (id: number) => looks.get(id),
    repaint(id: number, look: Look) {
      looks.set(id, look);
    },
    own: (): Look => lookOf(livery, 0),
    wear(l: Livery): Livery {
      livery = checkedLivery(l);
      return livery;
    },
    worn: (): Livery => livery,
    arm(kind: GunKind | null) {
      fitted = kind === null ? null : { kind };
    },
    fitted: () => fitted,
  };
}
