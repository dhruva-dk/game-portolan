# Portolan

Portolan is a single-player, offline game for iPad in landscape. You own and captain a two-ship racing team of sailing ships crewed by gulls in sunglasses. Each race is a five-minute, 80-ship battle royale on a small planet generated from a seed: 40 teams of two ships. You sail one ship by hand; a hired driver (at first your Uncle) sails the other as a bot. Between races you spend money in a lobby centered on your ship: you hire a driver, a designer and a mechanic, develop and build ship parts and guns, and sign sponsors. The other 39 teams play by exactly the same rules through a seeded policy. One league, ten races a season, seasons without end. You start last with a junk ship and climb. The tone is deliberate comedy: motorsport-team words applied to galleons.

The game generates all its art, sound and worlds in TypeScript and three.js; the tree at `main` imports no asset files. The first two attempts in the history (before the `reset` tag) imported textures and fonts; they were deleted with those attempts, which is why a full clone is large (`git clone --depth 1` avoids it).

## Setup

Requires Node 22.18 or newer, on macOS or Linux (the build script uses POSIX shell syntax). `npm run ios` also needs Xcode and `npx playwright install chromium`, which draws the app icon.

```sh
npm install
npm run build   # type-check and build the web app into dist/ (npm run ios runs this for you.)
npm test        # type-check, lint, format check and about 1,500 node tests (about 80 s)
npm run dev     # play in a browser with WebGPU: Chrome, Edge or Safari 26
npm run sim -- match --seed 1   # run a race headless and print its figures and hash
PORTOLAN_TEAM=<team id> npm run ios   # install on a connected iPad (iPadOS 26); needs Xcode
PORTOLAN_MODE=demo PORTOLAN_TEAM=<team id> npm run ios   # the same, with a staged career and race for showing the game
```

`ios/` is generated, not committed: `tools/app/ios/cli.ts` runs `cap add ios` when
it is missing, then applies every native change and draws the launch screen and
icon. Make native changes there, not in Xcode.

## Demo

```sh
npm run dev -- --mode demo   # then open the printed URL in Chrome or Safari 26
```

Demo mode (`src/app/demo.ts`) stages a career once per browser session: the team
Claude GP on seed `agentic`, five races in, with its driver released and the
strongest driver it can afford to sign, H. Brackgate, approached so he heads the
hiring shortlist. The player's hull is a quarter strength and the storm closes
four times as fast, so a race lasts about a minute and a half. On an iPad:
`PORTOLAN_MODE=demo PORTOLAN_TEAM=<team id> npm run ios`.

The debug page shows any planet: `http://localhost:5173/tools/app/debug.html?seed=109`
(the seed is a word or a number).

The results the project's write-up cites, and the commands that remake them, are
in [`evidence/`](evidence/README.md).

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
