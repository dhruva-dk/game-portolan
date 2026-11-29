import { MARKS } from './glyphs-marks.ts';
import { PARTS } from './glyphs-parts.ts';
import { ROLES } from './glyphs-roles.ts';
import { STATS } from './glyphs-stats.ts';
import { WEAPONS } from './glyphs-weapons.ts';
import type { Prim } from './prim.ts';

const DRAWN = { ...PARTS, ...WEAPONS, ...STATS, ...ROLES, ...MARKS };

export type Glyph = keyof typeof DRAWN;
export const GLYPHS: Readonly<Record<Glyph, readonly Prim[]>> = DRAWN;

export const stormMark = (closing: boolean): Glyph =>
  closing ? 'storm.closing' : 'storm.holding';

export const SMALLEST: readonly (readonly [Glyph, number])[] = [
  ['part.sails', 40],
  ['part.rigging', 40],
  ['part.rudder', 40],
  ['part.hull', 40],
  ['part.keel', 40],
  ['part.mounts', 40],
  ['part.gun', 40],
  ['weapon.cannon', 32],
  ['weapon.scatter', 32],
  ['weapon.repeater', 32],
  ['weapon.harpoon', 32],
  ['weapon.mortar', 32],
  ['stat.gunnery', 40],
  ['stat.helm', 40],
  ['stat.nerve', 40],
  ['territory', 40],
  ['stat.stormcraft', 40],
  ['stat.lookout', 40],
  ['stat.shield', 40],
  ['stat.healSpeed', 40],
  ['stat.healAmount', 40],
  ['stat.thrift', 40],
  ['stat.upkeep', 40],
  ['role.owner', 40],
  ['role.driver', 40],
  ['role.designer', 40],
  ['role.mechanic', 40],
  ['ship', 24],
  ['afloat', 40],
  ['heal', 40],
  ['storm', 32],
  ['storm.holding', 24],
  ['storm.closing', 24],
  ['gust', 32],
  ['target', 40],
  ['pennant', 40],
  ['table', 40],
  ['flag', 40],
  ['winter', 40],
  ['starburst', 24],
  ['coin', 24],
  ['star', 24],
  ['starHalf', 24],
  ['plus', 24],
  ['tick', 24],
  ['cross', 24],
  ['arrow', 24],
  ['counter', 24],
  ['pause', 24],
  ['wheel', 24],
  ['pin', 24],
  ['hourglass', 24],
];
