# Node and the browser can differ in the last bits

The tests run in Node. The game runs in the iPad's browser engine. Nothing in `npm test` checks that one seed builds the same planet and the same race in both.

The project measured the difference once, on 15 November, in a version of the game that was later set aside. Its tool `tools/league.ts` ran one race three ways: in Node, in the browser's Worker and on the page's thread. The Worker and the page agreed to the bit. Node did not, from the planet's ground onwards. The decision log of that version recorded it as issue #62 and ruled that a race's result need only be identical within one engine. That tool was not carried into the rebuild at the `reset` tag, so today nothing measures the gap.

The record, quoted from `docs/decisions.md` at the tag `parked/manager` (lines 141 to 149; the first entry was written in commit 6c1ec9af and the ruling in f85206bb, both on 15 November):

```
- **Question:** node and the Worker (step 5). **Choice:** `tools/league.ts` runs the race in node, in the league's
  Worker and on the page's thread. Worker and page agree to the bit; node does not, from the planet's ground on: V8's
  `Math.sin`, `cos`, `atan2`, `exp` and the like differ in their last bits between node 26.11 and Chromium 156. Left
  open as #62 (accept per-engine results, or our own math in sim and world); the tool still exits 1 on it.
- **Question:** #62, node and Chromium differing in the last bits. **Choice (the orchestrator's ruling):** a race's
  result must be identical within one engine only. `tools/league.ts` checks the Worker against the page, and node
  against node (the race run twice, each on a planet built afresh), and exits 1 only if either pair differs; where
  node and the browser part is still printed, for the record. No hand-written maths in sim/ or world/. **Why:** the
  game runs races only in the browser, and the journal stores each RaceResult rather than re-running it.
```

To read it in a clone of this repository (the tag is on GitHub):

```sh
git show parked/manager:docs/decisions.md | sed -n 141,149p
git show --stat 6c1ec9af f85206bb
```

What would close the gap: build one seed's planet and run one race in Node and on the iPad, and compare the two hashes. A race's hash is pinned in Node by `tests/sim/race.test.ts`.
