# Evidence

Everything the project's write-up and slides cite. Each folder says what was run, what it showed, and the commands that remake it. Nothing here is part of `npm test`, and `npm run check` lints only `src`, `tests` and `tools`, so the scripts kept here are not linted. The tools these runs use live under `tools/` and are linted and type-checked with the rest.

All runs used Node 26.11.1 on macOS; the project needs Node 22.18 or newer. Each command runs from the repository root unless a README says otherwise.

| Folder | Claim | Remade by |
|---|---|---|
| [`islands/`](islands/README.md) | Before commit 598ddc51 the release game's islands covered about 2% of the planet and fail today's 45% ± 1% check on all of seeds 1 to 10; the terrain passes on all of them. | `islands-measure.ts`, run in two old checkouts |
| [`terrain/`](terrain/README.md) | Over seeds 1 to 300 the repair always leaves one sailable sea; 298 seeds end within 45% ± 1% land, and seeds 78 and 278 end at 46.1%. Maps of the demo's planet, the one-continent seed 109 and seed 78, before and after the repair, and seeds 1 to 4 at 40, 45 and 50% land. | `npm run sim -- evidence/terrain/sweep.json`, `maps.json`, `tools/render/repair-map.ts` |
| [`seed/`](seed/README.md) | A person's draw does not depend on the order people are drawn in, or on who else is: the old named streams fail this, keyed draws pass. | `order-check.ts`, run in a `parked/manager` checkout and on `main` |
| [`hand-worked/`](hand-worked/README.md) | A bot sees a ship 5 m inside the notice range worked by hand from its lookout, not 5 m outside it, and not through land; it flees below the breaking point worked by hand from its nerve, not above it. | `node --test tests/sim/bot/hand-worked.test.ts` |
| [`planted-bug/`](planted-bug/README.md) | The territory test checks claimed area against the spherical-cap formula: 16 of 16 pass, and with each claimed cell counted at 90% of its area 10 fail. | `node --test tests/sim/territory.test.ts`, `git apply plant.diff` |
| [`offer/`](offer/README.md) | The two regression tests for "the signing offer did nothing when pressed" fail on the code before commit 070b99fd and pass on it. | `old-test.ts`, run in two old checkouts |
| [`duel/`](#duel) | The driver the demo hires, H. Brackgate, beats Uncle's stats 35 to 5 in equal ships, and the chain from the career seed to that result. | `npm run sim`, `tools/app/seed-chain.ts` |
| [`passive/`](passive/README.md) | A ship given no input places 28th of 80 at the median; the same ship sailed by a bot places 52nd. | `tools/career/passive.ts` |
| [`engine-gap/`](engine-gap/README.md) | Node and the browser can build a seed differently, and nothing today checks they agree: the one measurement, from 15 November, quoted from the decision log. | `git show parked/manager:docs/decisions.md` |
| [`overview.md`](overview.md) and [`maintainers.md`](maintainers.md) | The demo, history, architecture and known limits moved here from the top-level README, and the notes for changing the code. | |
| [`architecture/`](#architecture) | The sixteen boxes of `src/` and the rule that each imports only those beneath it; and the loop between the career reducer and the headless sim. | drawn by hand from `eslint.config.js` and the files the loop names |

## Duel

`brackgate-vs-uncle.json` puts two level-50 ships on the default planet. One has H. Brackgate's stats today (gunnery 16, helm 14, nerve 13, territory 13, stormcraft 12, lookout 15). The other has the stand-in's, Uncle's (2, 1, 1, 2, 1, 1). The ships are the same in all else, so only the drivers differ. The scenario is sailed over 20 match seeds, each from both starts, which makes 40 duels.

- **Result** (`duel-output.txt`, `duels.json`): Brackgate wins 35 and Uncle 5. Brackgate lands 167 of 273 shots (61%) and Uncle 15 of 54 (28%). A ship sunk by the other went down a median 2.4 s after that ship's first hit on it. Five duels were ended by the storm with no shot fired. Four of Uncle's five wins are among them: Brackgate sunk by the storm, not by Uncle.
- **The chain** (`chain.svg`, `chain.png`, `chain.json`), drawn by `tools/app/seed-chain.ts`:
  - The career seed `agentic` gives the keyed draws that make person 163: a level, a spikiness and a shape. The tool draws them again and checks them against the career the demo saves.
  - Those draws give his peak stats, then his stats at age 30.
  - The stats give the bot's temper: how far he notices a ship, how fast he reacts, how far he misses at 100 m, whether he wants to fight or flee, and which tricks he knows.
  - The temper gives the duel's tallies.

```sh
npm run sim -- evidence/duel/brackgate-vs-uncle.json --runs 20 --subject evidence-duel
cp captures/<the folder it names>/duels.json evidence/duel/duels.json
node tools/app/seed-chain.ts evidence/duel/duels.json     # writes chain.json and chain.svg
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=2 --window-size=1280,540 \
  --screenshot=$PWD/evidence/duel/chain.png file://$PWD/evidence/duel/chain.svg
```

The duel hash printed should be `bd0d394f`.

## Architecture

`architecture.svg` and its render `architecture.png` are drawn by hand from the `BOXES` table at the top of `eslint.config.js`. That table lists, for each folder of `src/`, the folders it may import and which of their files. The eslint rule built from it fails `npm test` on any other import. To check the picture against the rule, read the table:

```sh
sed -n '/^const BOXES/,/^};/p' eslint.config.js
```

`loop.svg` and its render `loop.png` show the career reducer and the headless sim. Commands from your lobby taps and from the 39 rival teams' policy go into `apply(state, command)` (`src/career/apply.ts`). `StartRace` gives the match setup the sim sails. Each step, `stepSim(sim, hands)` (`src/sim/step/step.ts`) takes your hands at sea, or, headless, hands held still or a bot's. The result and its hash go back into `apply` as the `RecordRace` command (`src/app/launch.ts`, `recordOf`). It is drawn by hand from those files and the others it names.

Render each PNG the same way as the duel's chain, with `--window-size=1280,720`.
