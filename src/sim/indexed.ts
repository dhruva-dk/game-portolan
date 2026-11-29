export interface Indexed<T> {
  readonly byId: Map<number, T>;
  list: readonly T[] | null;
}

export const indexed = <T>(): Indexed<T> => ({ byId: new Map(), list: null });

export function byIdOf<T extends { id: number }>(
  ix: Indexed<T>,
  of: readonly T[]
): ReadonlyMap<number, T> {
  if (of === ix.list) return ix.byId;
  ix.byId.clear();
  for (const t of of) ix.byId.set(t.id, t);
  ix.list = of;
  return ix.byId;
}

export const stale = <T>(ix: Indexed<T>) => {
  ix.list = null;
};
