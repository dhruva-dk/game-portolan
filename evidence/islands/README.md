# Land coverage: the island game before 598ddc51 vs the terrain at HEAD

The claim being checked: before terrain, the release game had far too little land; the terrain version has the 45% the requirement asked for.

## What switched

Commit `598ddc51` (Nov 19) changes a single line in `src/main.ts`, the release setup:

```
-  seed: SEED, land: 'islands', ...
+  seed: SEED, land: 'terrain', ...
```

So at `598ddc51^` (`635fe38d`) the game built its land with `createWorld(seed, 'islands', ...)`, which calls `landOf(seed, 'islands')` and then `planetOf(seed, land)`, which calls `createPlanet(seed)` in `src/world/planet.ts`. That is the islands model: islands spread over a sand-bank sea floor. The terrain existed then only behind `?terrain` on the debug page. At `b6fc7472`, the head of `main` when this was measured,, `src/planet/land/land.ts` has one kind of land: `landOf(seed) = createTerrain(seed)` and `planetOf(seed, land) = terrainPlanet(land, seed)`.

## What was measured, and how

One script, `islands-measure.ts`, runs unchanged in both trees. It checks which folder layout the tree has (`src/world/land.ts` before, `src/planet/land/...` at HEAD) and imports that tree's own modules. For each planet seed 1 to 10 it builds the planet the release game would build, then measures it:

- **Land is decided by** `planet.height(p) > 0`. `Planet.height` is documented in both trees as "metres above sea level at direction p (negative under water)". The same rule is used in both trees.
- **land(a)** is the main number: the fraction of 200,000 fixed, evenly spread directions (a Fibonacci sphere) where the height is above 0. Because the directions are evenly spread over the sphere, this fraction is the share of the surface area that is land.
- **land(b)** is a cross-check: the height at the centre of each of the 393,216 cells of the game's cube grid, weighted by each cell's area (`areaOf`).
- **stats.landAfter** (HEAD only) is the terrain's own land share, the number the HEAD test asserts on.
- **land-check** applies the land half of today's test (`tests/planet/terrain.test.ts:30`): PASS if |land(a) − 0.45| < 0.01.
- **test-sea** (HEAD only) is the test's own sea count: the connected parts of `terrain.water && terrain.shore >= 14`. The island model has no `water`/`shore` arrays, so this can't be computed before 598ddc51.
- **grid-sea** is one sea count computed the same way for both trees: cells with height < 0 that are at least 14 m (`TERRAIN.clear`) from the coast (`shoreOf(height, 0)`), counted with `components`. The column after it lists the area of every body except the largest.

## Results (Node v26.11.1)

| seed | before 598ddc51: islands, land(a) | land(b) | land-check | b6fc7472: terrain, land(a) | land(b) | stats.landAfter | land-check | test-sea |
|---|---|---|---|---|---|---|---|---|
| 1 | 1.582% | 1.589% | FAIL | 45.165% | 45.150% | 45.150% | PASS | 1 |
| 2 | 2.068% | 2.061% | FAIL | 44.810% | 44.765% | 44.765% | PASS | 1 |
| 3 | 1.990% | 1.990% | FAIL | 45.113% | 45.089% | 45.089% | PASS | 1 |
| 4 | 1.920% | 1.921% | FAIL | 45.309% | 45.276% | 45.276% | PASS | 1 |
| 5 | 2.361% | 2.361% | FAIL | 44.925% | 44.891% | 44.891% | PASS | 1 |
| 6 | 1.887% | 1.901% | FAIL | 44.773% | 44.732% | 44.732% | PASS | 1 |
| 7 | 1.585% | 1.577% | FAIL | 45.452% | 45.462% | 45.462% | PASS | 1 |
| 8 | 1.893% | 1.887% | FAIL | 44.961% | 44.926% | 44.926% | PASS | 1 |
| 9 | 1.979% | 1.969% | FAIL | 44.717% | 44.694% | 44.694% | PASS | 1 |
| 10 | 1.558% | 1.563% | FAIL | 44.543% | 44.537% | 44.537% | PASS | 1 |

Seed 3 is the seed the release game opened on (`SEED = 3`).

Across these 10 seeds, the islands cover 1.56% to 2.36% of the planet, so all 10 fail the 45% ± 1% check. The terrain covers 44.54% to 45.45%, so all 10 pass. The two independent area estimates, (a) and (b), agree to within 0.05 percentage points in both trees.

The real HEAD test (`node --test --test-name-pattern="land is its share" tests/planet/terrain.test.ts`, seeds 1 and 2) also passed in the HEAD worktree.

**About the sea count.** `grid-sea` gives more than one body in both trees: 2 to 5 with islands, 1 to 5 with terrain. The extra bodies are small. With terrain they are one or two cells each (9 to 19 m²). With islands they are 9 to 362 m². These come from recomputing the coastline from the height instead of from the terrain's own relief and sea level, so they show this method's sub-cell noise, not separate seas. By the test's own logic, the terrain's sea is a single body for all 10 seeds. Since `grid-sea` gives "one main ocean plus specks" in both trees, it doesn't tell the two models apart. The difference between the models is the land share.

Full output is in `before-598ddc51.txt` and `head.txt`.

## Reproduce

From a checkout of this repository. No `npm install` is needed in the old trees, because the script imports only pure-TypeScript modules. The script is kept here, outside `src`, `tests` and `tools`, so `npm test` neither runs nor lints it.

```sh
E=$PWD/evidence/islands
git worktree add --detach /tmp/portolan-islands 598ddc51^
git worktree add --detach /tmp/portolan-terrain b6fc7472
(cd /tmp/portolan-islands && node $E/islands-measure.ts .)   # compare with before-598ddc51.txt
(cd /tmp/portolan-terrain && node $E/islands-measure.ts .)   # compare with head.txt
(cd /tmp/portolan-terrain && node --test --test-name-pattern="land is its share" tests/planet/terrain.test.ts)
git worktree remove --force /tmp/portolan-islands
git worktree remove --force /tmp/portolan-terrain
```

The `tree:` line at the top of each output names the scratch checkout used at the time. Arguments: `node islands-measure.ts [repo-dir] [seeds]`, by default the current directory and `1,2,...,10`; `node islands-measure.ts . 1,2` measures only the test's seeds. Each tree takes 1 to 2 seconds per seed.
