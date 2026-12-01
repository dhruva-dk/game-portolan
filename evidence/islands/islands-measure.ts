import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execSync } from 'node:child_process';

const repo = resolve(process.argv[2] ?? process.cwd());
const seeds = (process.argv[3] ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const FIB = 200_000;
const TARGET = 0.45, TOLERANCE = 0.01;

type Vec3 = [number, number, number];
type Planet = { height(p: Vec3): number };
const load = (rel: string) => import(pathToFileURL(join(repo, rel)).href);

const before = existsSync(join(repo, 'src/world/land.ts'));
const layout = before
  ? { land: 'src/world/land.ts', cells: 'src/world/cells.ts', grid: 'src/world/terrain-grid.ts', terrain: 'src/world/terrain.ts' }
  : { land: 'src/planet/land/land.ts', cells: 'src/planet/cells.ts', grid: 'src/planet/land/terrain-grid.ts', terrain: 'src/planet/land/terrain.ts' };

const landMod = await load(layout.land);
const cellsMod = await load(layout.cells);
const gridMod = await load(layout.grid);
const terrainMod = await load(layout.terrain);

const CELLS: number = cellsMod.CELLS;
const centre: (c: number) => Vec3 = cellsMod.centreOf ?? cellsMod.centerOf;
const areaOf: (c: number) => number = gridMod.areaOf;
const CLEAR: number = terrainMod.TERRAIN.clear;
const shoreOf = (field: Float32Array): Float32Array =>
  before ? gridMod.shoreOf(field, 0) : gridMod.shoreOf(gridMod.centersOf(), field, 0);

function releasePlanet(seed: number): { planet: Planet; kind: string; landAfter: number | null; testSea: number | null } {
  if (before) {
    const land = landMod.landOf(seed, 'islands');
    return { planet: landMod.planetOf(seed, land), kind: land.kind, landAfter: null, testSea: null };
  }
  const land = landMod.landOf(seed);
  const sail = Uint8Array.from({ length: CELLS }, (_, c) => +(land.water[c] && land.shore[c] >= CLEAR));
  return { planet: landMod.planetOf(seed, land), kind: 'terrain', landAfter: land.stats.landAfter, testSea: gridMod.components(sail).area.length };
}

const golden = Math.PI * (3 - Math.sqrt(5));
const fib: Vec3[] = Array.from({ length: FIB }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / FIB, r = Math.sqrt(1 - y * y), t = golden * i;
  return [Math.cos(t) * r, y, Math.sin(t) * r];
});

const commit = execSync('git rev-parse --short HEAD', { cwd: repo }).toString().trim();
console.log(`tree: ${repo}`);
console.log(`commit: ${commit}  layout: ${before ? 'src/world (before 598ddc51)' : 'src/planet (HEAD)'}  node: ${process.version}`);
console.log(`land decided by: planet.height(p) > 0 (Planet.height: metres above sea level, negative under water)`);
console.log(`(a) land share: ${FIB} Fibonacci-sphere unit vectors, fraction with height > 0`);
console.log(`(b) grid: height at each of ${CELLS} cell centres; land share area-weighted by areaOf; sailable = water && shoreOf(height, 0) >= ${CLEAR} m; grid-sea = components(sailable) count`);
console.log(`land-check: |land share (a) - ${TARGET}| < ${TOLERANCE} (the land half of tests/planet/terrain.test.ts at HEAD)`);
console.log(`test-sea: the test's own sea count, components(terrain.water && terrain.shore >= ${CLEAR}); only the terrain has those arrays`);
console.log('');
console.log('seed  kind      land(a)   land(b)   stats.landAfter  land-check  test-sea  grid-sea  grid-sea-other-bodies-m2');

for (const seed of seeds) {
  const { planet, kind, landAfter, testSea } = releasePlanet(seed);
  let hits = 0;
  for (const p of fib) if (planet.height(p) > 0) hits++;
  const shareA = hits / FIB;

  const field = new Float32Array(CELLS);
  let landArea = 0, total = 0;
  for (let c = 0; c < CELLS; c++) {
    const h = planet.height(centre(c));
    field[c] = h;
    const a = areaOf(c);
    total += a;
    if (h > 0) landArea += a;
  }
  const shareB = landArea / total;
  const shore = shoreOf(field);
  const sail = Uint8Array.from({ length: CELLS }, (_, c) => +(field[c] < 0 && shore[c] >= CLEAR));
  const areas: number[] = [...gridMod.components(sail).area].sort((a: number, b: number) => b - a);
  const bodies = areas.length;
  const others = areas.slice(1).map((a) => Math.round(a)).join(',') || '-';

  const landOk = Math.abs(shareA - TARGET) < TOLERANCE;
  console.log(
    `${String(seed).padEnd(6)}${kind.padEnd(10)}${(100 * shareA).toFixed(3).padStart(7)}%  ${(100 * shareB).toFixed(3).padStart(7)}%  ` +
    `${(landAfter === null ? 'n/a' : (100 * landAfter).toFixed(3) + '%').padStart(15)}  ${(landOk ? 'PASS' : 'FAIL').padStart(10)}  ` +
    `${String(testSea ?? 'n/a').padStart(8)}  ${String(bodies).padStart(8)}  ${others}`,
  );
}
