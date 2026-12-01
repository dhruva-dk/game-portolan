## Demo

```sh
npm run dev -- --mode demo   # then open the printed URL in Chrome or Safari 26
```

Demo mode (`src/app/demo.ts`) stages a career once per browser session: the team
Claude GP on seed `agentic`, five races in. The team starts its career rich
(100,000) with level-88 parts and repeaters on both ships, so it sits in the top
five of the league in every part; its hull design is 12 levels above the hull it
has built, so the ship screen offers that upgrade. Its driver is released, so
Uncle sails the second ship, and H. Brackgate is approached so he heads the
hiring shortlist. The career has heard every line Uncle says, so no tip covers
the demo; Settings, Reset Uncle brings them back. The race is the season's race
as any career sails it, full hull and the storm at its own pace. On an iPad:
`PORTOLAN_MODE=demo PORTOLAN_TEAM=<team id> npm run ios`.

The debug page shows any planet: `http://localhost:5173/tools/app/debug.html?seed=109`
(the seed is a word or a number).

The results the project's write-up cites, and the commands that remake them, are
in [`evidence/`](README.md).

## History

The project began on 16 October 2026 from an empty repository. The first two
attempts are kept in the history (tags `agent-initial` and `pre-reset`); the
game here was rebuilt from an empty tree at the `reset` tag (`c38c9922`, 11
November), so `git diff --stat reset..main` is the presented work.

## Architecture

A sketch. What binds is the tables in `eslint.config.js` and the checks in
`tests/repo/`, which `npm test` runs.

- `src/` is sixteen boxes, one folder each. From the bottom: `math`, `livery`,
  `planet`, `sim`, `career`, `render`, `play`, `audio`, `ui/draw`, `ui/base`,
  `ui/widgets`, `ui/guide`, `ui/globe`, `ui/sea`, `ui/lobby`, `app`. A box
  imports only boxes beneath it, and only through the files `BOXES` lists. A
  tool in `tools/<box>/` reaches only that box and those beneath it.
- `planet` turns a seed into terrain: noise over a cube-sphere grid, a sea level
  that leaves 45% land, then channels dug and ponds filled until the sailable
  sea is one body.
- `sim` steps one match on a fixed 1/30 s tick: a `SimState` record moved by
  `stepSim`, bots included. `career` is the season: state, commands, a pure
  `apply` and views; every random value is a keyed hash of the career seed
  (`career/draw.ts`). `play` is one race as the player has it and fills
  `render/snapshot.ts`, which `render` draws with three.js on WebGPU. `ui/*` is
  DOM and SVG. `app` wires the scenes.
- `src/app/compose.ts` builds the app from the values it is handed;
  `src/app/main.ts` only collects them from the browser. The debug page
  (`tools/app/debug.html`) is built through the same compose.
- One clock (`ui/base/clock.ts`), ticked only by `ui/base/frames.ts`.
  `Math.random` is read only in `main.ts` and handed down. `math`, `livery`,
  `planet`, `sim` and `career` are deterministic.
- Decisions are pure reducers tested in node; a view holds one value in
  `hold()` and draws it.
- Race hashes are pinned in `tests/sim/race.test.ts` for match 3 (`41c1be4a`),
  match 11 with four teams (`0eb248d0`) and match 23 with five lone ships on
  planet 8 (`d503a4ce`).

Notes that matter only when changing the code are in `evidence/maintainers.md`.

## Known limits

- The tests run in Node; the game runs in the iPad's browser engine. Nothing
  checks that one seed builds the same world in both. On 15 November an
  earlier version found Node and Chromium apart from the planet's ground on,
  because `Math.sin`, `cos`, `atan2` and `exp` may differ in their last bits
  between engines; the check that found it was not carried over
  (`evidence/engine-gap/`).
- Terrain is tested on two seeds. Over seeds 1 to 300, seeds 78 and 278 end at
  46.1% land against a target of 45% ± 1%, because the sea level is set before
  ponds are filled and is not set again after (`evidence/terrain/`).
- Hiding pays. Over 40 first races, the player's ship given no input placed
  28th of 80 at the median and the same ship sailed by a stat-10 bot 52nd,
  because place is the order ships sink and a ship nobody finds lasts until
  the storm (`evidence/passive/`).
- Screens are checked in a real browser only by a hunt script kept outside the
  repo; `npm test` drives them on a stand-in DOM (`tests/ui/base/dom.ts`) and
  never draws a frame. Shaders and render's per-frame code are pinned by
  nothing.
- A save that cannot be read is treated as no save (`careerAt` in
  `src/app/save.ts`), the backup the same; a new career started then is saved
  over both copies.
- Behaviour pins are narrow: three race setups, one scripted play session and
  per-screen markup hashes.
