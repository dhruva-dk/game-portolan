import { EMBLEMS, LIVERY, type Livery } from '../livery/livery.ts';
import type { Vec3 } from '../math/sphere.ts';
import type { GunKind } from '../sim/gun-kinds.ts';
import type { MatchSetup } from '../sim/setup.ts';
import type { Look } from '../render/snapshot.ts';
import { lookOf, checkedLivery } from './livery-look.ts';

export interface Dressing {
  readonly looks: ReadonlyMap<number, Look>;
  readonly colors: readonly Vec3[];
  readonly livery: Livery;
  readonly fitted: { readonly kind: GunKind } | null;
}

export const bare = (): Dressing => ({
  looks: new Map(),
  colors: [],
  livery: LIVERY,
  fitted: null,
});

export const undressed = (d: Dressing): Dressing => ({
  ...d,
  looks: new Map(),
  colors: [],
});

function dressedAll(
  d: Dressing,
  each: readonly (readonly [number, Look])[]
): Dressing {
  const looks = new Map(d.looks),
    colors = d.colors.slice();
  for (const [id, look] of each) {
    looks.set(id, look);
    colors[id] = look.sail;
  }
  return { ...d, looks, colors };
}

export const dressed = (d: Dressing, id: number, look: Look): Dressing =>
  dressedAll(d, [[id, look]]);

export const teamLook =
  (setup: MatchSetup, liveries: readonly Livery[]) =>
  (id: number): Look =>
    lookOf(
      liveries[setup.ships[id].team] ?? LIVERY,
      setup.ships[id].team % EMBLEMS
    );

export const fleetDressed = (
  d: Dressing,
  look: (id: number) => Look,
  fleet: readonly { id: number }[]
): Dressing =>
  dressedAll(
    d,
    fleet.map(({ id }): [number, Look] => [id, look(id)])
  );

export const repainted = (d: Dressing, id: number, look: Look): Dressing => ({
  ...d,
  looks: new Map(d.looks).set(id, look),
});

export const ownLook = (d: Dressing): Look => lookOf(d.livery, 0);

export const wearing = (d: Dressing, l: Livery): Dressing => ({
  ...d,
  livery: checkedLivery(l),
});

export const armed = (d: Dressing, kind: GunKind | null): Dressing => ({
  ...d,
  fitted: kind === null ? null : { kind },
});
