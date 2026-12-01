# The territory test catches a planted bug

`tests/sim/territory.test.ts` checks the territory grid against an answer it does not get from the code under test: the area of a spherical cap, `2πR²(1 − cos θ)`. A ship sails a loop of angular radius θ round a pole, which claims the cap inside it. The test then compares the claimed area the grid reports with that formula. It allows a band of error set by the strip a ship paints and the grid's cell size. The loops cross one face of the cube-sphere grid, four face edges, and a corner where three faces meet.

## The plant

`plant.diff` changes one line in `src/sim/territory.ts`, so that a cell a team claims adds only 90% of its area to that team's total:

```diff
-  if (to) t.area[to - 1] += a;
+  if (to) t.area[to - 1] += a * 0.9;
```

## Result

- `clean.txt`: the test file on the code as committed. 16 tests, 16 pass.
- `planted.txt`: the same file with the plant. 10 fail and 6 pass. The cap tests report errors from −2,254 m² to −110,904 m², all of them below the band's floor. Five of the six that still pass check things a 10% undercount does not change: the grid's cells and neighbors, determinism, and three tests of which cells change hands. The sixth is a loop round half the planet, which allows a share from 45% to 55% and so still passes at 90% of a half.

## Reproduce

From the repository root:

```sh
node --test tests/sim/territory.test.ts          # 16 pass
git apply evidence/planted-bug/plant.diff
node --test tests/sim/territory.test.ts          # 10 fail
git apply -R evidence/planted-bug/plant.diff
```
