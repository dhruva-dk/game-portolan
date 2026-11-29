import type { Sight } from './sight.ts';
import type { Vec3 } from '../math/sphere.ts';

export type Hands = {
  readonly course: Vec3 | null;
  readonly throttle: number;
  readonly aim: Sight | null;
  readonly fire: boolean;
  readonly gust: boolean;
  readonly heal: number | null;
};
