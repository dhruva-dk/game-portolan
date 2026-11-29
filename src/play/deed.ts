import { FELT } from './tuning.ts';
import type { GunKind, Rarity } from '../sim/gun-kinds.ts';
import type { Vec3 } from '../math/sphere.ts';

export type Deed = { seq: number; time: number; at: Vec3; ship: number } & (
  | { kind: 'fired' | 'winding' | 'reloading' | 'reloaded'; gun: GunKind }
  | { kind: 'fell'; land: boolean }
  | {
      kind: 'struck';
      by: number;
      shield: number;
      hull: number;
      broke: boolean;
      ram: boolean;
    }
  | { kind: 'sank'; by: number | null }
  | { kind: 'took'; heal: Rarity; slot: number }
  | { kind: 'mended'; heal: Rarity }
  | { kind: 'gust' }
);

export const LIFT: Record<Deed['kind'], number> = {
  fired: 3,
  winding: 3,
  reloading: 3,
  reloaded: 3,
  fell: 0,
  struck: 2,
  sank: 2,
  took: 0.5,
  mended: 2,
  gust: 2,
};

export type Moment = Deed & {
  seen: { x: number; y: number } | null;
  bearing: number;
  meters: number;
  whence: number | null;
};

export type Blow = 'broke' | 'hull' | 'shield';
export const blowOf = (d: { broke: boolean; hull: number }): Blow =>
  d.broke ? 'broke' : d.hull > 0 ? 'hull' : 'shield';
export const felt = {
  dealt: (points: number) =>
    Math.min(FELT.most, FELT.dealt + points / FELT.points),
  taken: (points: number) =>
    Math.min(FELT.most, FELT.taken + points / FELT.points),
};
