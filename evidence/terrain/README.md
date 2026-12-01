# Terrain: 45% land, one sea, on any seed

`src/planet/land/terrain.ts` turns a seed into a planet in three steps:

1. Noise over the cube-sphere grid gives a height field.
2. The sea level is set so 45% of the surface is land.
3. A repair joins the sea into one body. Every patch of sailable water too far from the main sea either gets a channel dug to it or is filled in as land.

`tests/planet/terrain.test.ts` checks this on seeds 1 and 2: land within 45% ± 1%, and exactly one sailable sea. This folder runs the same two measures over 300 seeds, and draws the repair on the planets the slides show.

## Files

- `sweep.json`: the scenario for seeds 1 to 300 at 45% land. `sweep-output.txt` is what it printed, one line per seed. `sweep-stats.jsonl` holds the same figures as data, and `sweep-summary.json` the run's summary.
- `maps.json`: the scenario for three planets. `maps-output.txt` and `maps-stats.jsonl` are what it printed and wrote.
  - 2028057357, the planet of the demo's race. Its seed is `seedOf('agentic/1/6')`: the career seed `agentic`, season 1, race 6.
  - 109, the seed whose land is nearly all one continent.
  - 78, the seed that ends furthest from 45%.
- `demo-planet-agentic-1-6.png` and `seed-109-one-landmass.png`: the finished planets, from the terrain tool.
- `demo-planet-agentic-1-6-repairs.png` and `seed-78-repairs.png`: the same maps with the repair marked. Red cells are channels dug and purple cells are ponds filled.
- `before-after-agentic-1-6.png`, `before-after-109.png` and `before-after-78.png`, from `tools/render/repair-map.ts`. Each image puts two maps side by side:
  - Left: the sea before the repair. The main sea is dark blue, every other sailable sea has its own colour, and water too narrow to sail is pale blue.
  - Right: after the repair, with channels in red and filled ponds in purple.

- `shares.json`: seeds 1 to 4 at 40%, 45% and 50% land, a re-run with today's terrain of the comparison the land share was chosen from on 18 November (commit 32f3b84b). `shares-sheet.png` is its contact sheet: one row per seed and, from left, two views each of 40%, 45% and 50%, with the repair marked. `shares-output.txt` and `shares-stats.jsonl` hold its figures.

## Results

Over seeds 1 to 300:

- **One sea:** every seed ends with exactly one sailable sea. Before the repair there were 29 to 85 separate seas, with a median of 46.
- **Land share:** 298 seeds end within 45% ± 1%. Seeds 78 and 278 end at 46.10% and would fail the test's check. The cause is the order of the steps. The sea level is set to give 45% before the repair, and filling ponds then adds land. Nothing sets the level again afterwards. The lowest share in the sweep is 44.46%.
- **One continent:** on four seeds a single landmass holds more than 90% of the land: 46 (94.6%), 56 (94.1%), 104 (90.4%) and 109 (95.3%).

**40%, 45% or 50% land:** at 50% the land clumps. The largest landmass's share of all land, at 40%, 45% and 50%, is 35.7%, 34.2% and 86.6% on seed 1; 27.0%, 28.7% and 34.1% on seed 2; 49.9%, 54.4% and 62.7% on seed 3; and 24.1%, 25.4% and 38.7% on seed 4. Every seed's largest landmass grows from 45% to 50%, seed 1's from a third of the land to most of it.

On the demo planet the repair dug 58 channels and filled 63 ponds, taking 59 separate seas down to 1.

The before maps rebuild "before" from the finished terrain. A cell counts as water before the repair if it is water now and was not dug, or if it was filled. So their count of separate seas (56, 46, 55) is a little below the count the terrain records as it runs (59, 48, 66). The images show where the repair worked. The terrain's own counts are the ones in the stats.

## Reproduce

From the repository root, with Node 22.18 or newer (these runs used Node 26.11.1). `npm run sim` writes each run to a new folder under `captures/`, which git ignores.

```sh
npm run sim -- evidence/terrain/sweep.json   # several minutes; compare with sweep-output.txt
npm run sim -- evidence/terrain/maps.json    # compare with maps-output.txt; the PNGs are in the capture folder
npm run sim -- evidence/terrain/shares.json  # compare with shares-output.txt; sheet.png in the capture folder
node tools/render/repair-map.ts evidence/terrain agentic/1/6 109 78   # rewrites the before-after PNGs
```

The terrain is deterministic for its seed, so each line of output should match. Only the `ms` timings will differ.
