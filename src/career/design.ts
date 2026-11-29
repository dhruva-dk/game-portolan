import { perKind, type GunKind } from '../sim/gun-kinds.ts';
import {
  perLine,
  type Design,
  type Levels,
  type Line,
  type Part,
  type Ship,
  type Team,
} from './state.ts';

type Designing = Pick<Team, 'design' | 'pick'>;

const perPart = (f: (line: Part) => number): Record<Part, number> => ({
  sails: f('sails'),
  rigging: f('rigging'),
  rudder: f('rudder'),
  hull: f('hull'),
  keel: f('keel'),
  mounts: f('mounts'),
});

export const designOf = (team: Designing, line: Line): number =>
  line === 'gun' ? team.design.guns[team.pick] : team.design[line];

export const designLevels = (team: Designing): Levels =>
  perLine((line) => designOf(team, line));

export const targetOf = (design: Design, ship: Ship, line: Line): number =>
  line === 'gun' ? design.guns[ship.gun] : design[line];

export const targetLevels = (design: Design, ship: Ship): Levels =>
  perLine((line) => targetOf(design, ship, line));

export const designFrom = (
  part: (line: Part) => number,
  gun: (kind: GunKind) => number
): Design => ({ ...perPart(part), guns: perKind(gun) });

export const everyDesign = (
  design: Design,
  f: (level: number) => number
): Design =>
  designFrom(
    (line) => f(design[line]),
    (kind) => f(design.guns[kind])
  );

export const developed = (
  team: Designing,
  grow: (level: number, line: Line) => number
): Design =>
  designFrom(
    (line) => grow(team.design[line], line),
    (kind) =>
      kind === team.pick
        ? grow(team.design.guns[kind], 'gun')
        : team.design.guns[kind]
  );
