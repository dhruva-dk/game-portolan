import type { Planet } from './planet.ts';
import { terrainPlanet } from './planet-terrain.ts';
import { createTerrain, type Terrain } from './terrain.ts';

export { BANDS } from './planet-terrain.ts';
export { heightBounds } from './terrain.ts';
export { bakeFaces } from './planet.ts';
export {
  scatterTerrain,
  type Palm,
  type Rock,
  type Shrub,
} from './terrain-scatter.ts';

export type Land = Terrain;

export const landOf = (seed: number): Land => createTerrain(seed);

export const planetOf = (seed: number, land: Land): Planet =>
  terrainPlanet(land, seed);
