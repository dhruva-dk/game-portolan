# Portolan

Portolan is a single-player, offline game for iPad in landscape. You own and captain a two-ship racing team of sailing ships crewed by gulls in sunglasses. Each race is a five-minute, 80-ship battle royale on a small planet generated from a seed: 40 teams of two ships. You sail one ship by hand; a hired driver (at first your Uncle) sails the other as a bot. Between races you spend money in a lobby centered on your ship: you hire a driver, a designer and a mechanic, develop and build ship parts and guns, and sign sponsors. The other 39 teams play by exactly the same rules through a seeded policy. One league, ten races a season, seasons without end. You start last with a junk ship and climb. The tone is deliberate comedy: motorsport-team words applied to galleons.

The game generates all assets, art and game in TypeScript and Three.js. No assets are imported.

## Setup

Requires Node 22.18 or newer.

```sh
npm install
npm run build   # type-check and build the web app into dist/ (npm run ios runs this for you.)
npm test        # type-check, lint, format check and the unit tests (under a minute)
npm run dev     # play in a browser with WebGPU: Chrome, Edge or Safari 26
npm run sim -- match --seed 1   # run a race headless and print its figures and hash
PORTOLAN_TEAM=<team id> npm run ios   # install on a connected iPad (iPadOS 26); needs Xcode
PORTOLAN_MODE=demo PORTOLAN_TEAM=<team id> npm run ios   # the same, with a staged career and race for showing the game
```

`ios/` is generated, not committed: `tools/app/ios/cli.ts` runs `cap add ios` when
it is missing, then applies every native change and draws the launch screen and
icon. Make native changes there, not in Xcode.

## Architecture

A sketch, subject to change and not binding. What binds is the tables in
`eslint.config.js` and the checks in `tests/repo/`, which `npm test` runs.

- `src/` is sixteen boxes, one folder each. From the bottom: `math`, `livery`,
  `planet`, `sim`, `career`, `render`, `play`, `audio`, `ui/draw`, `ui/base`,
  `ui/widgets`, `ui/guide`, `ui/globe`, `ui/sea`, `ui/lobby`, `app`. A box
  imports only boxes beneath it, and only through the files `BOXES` lists.
- `sim` steps one match on a fixed tick: a `SimState` record moved by
  `stepSim`. `career` is the season: state, commands, `apply` and views. `play`
  is one race as the player has it and fills `render/snapshot.ts`, which
  `render` draws with three.js. `ui/*` is DOM and SVG. `app` wires the scenes.
- `src/app/compose.ts` builds the app from the values it is handed;
  `src/app/main.ts` only collects them from the browser. The debug page
  (`tools/app/debug.html`) is built through the same compose.
- One clock (`ui/base/clock.ts`), ticked only by `ui/base/frames.ts`.
  `Math.random` is read only in `main.ts` and handed down. `math`, `livery`,
  `planet`, `sim` and `career` are deterministic.
- Decisions are pure reducers tested in node; a view holds one value in
  `hold()` and draws it. Module state lives only in the files `MODULE_STATE_IN`
  names, each with its reason.
- Engine tuning sits in a `tuning.ts` or a named constant. The sound recipes
  and the ship's form (`CONTENT_IN`) keep their numbers in place and are pinned
  to the byte.
- `tests/` and `tools/` have a folder per box. Race hashes for seeds 1, 7 and
  42 are pinned in `tests/sim/race.test.ts`.

## Known limits

- Screens are checked in a real browser only by a hunt script kept outside the
  repo; `npm test` drives them on a stand-in DOM (`tests/ui/base/dom.ts`) and
  never draws a frame.
- Shaders and render's per-frame code are pinned by nothing.
- Behaviour pins are narrow: three race setups, one scripted play session and
  per-screen markup hashes.
- Eight page-wide singletons stay module state: the clock, timers, trace, tap
  gate, page, beats, `still.ts` and the SVG id counter. Tests reset the clock
  with `resetClock`, which exists for them alone.
- `stepSim` writes `SimState` in place, for speed.
- The per-frame draw pool (`play/draw-list.ts`) reuses its slots; a reader that
  keeps a `ShipDraw` past its frame sees it change.
- UI numbers follow `ui/base/tokens.ts` by convention; the tuning rule covers
  only the engine boxes.
- `BUILT_ONCE` checks who imports a maker, not how often it is called.
- The import limit counts entries, so `career/views/` is one entry for many
  files.
- Five files read layout as whole-file exemptions (`LAYOUT_EXEMPT`).
- The voice check skips test titles and strings; some test titles still use sea
  words.
- The written-literal check cannot see a literal stored in an object field, or
  one returned and written by its caller.
- The bench (`tools/app/bench.ts`) wires the race scene itself rather than
  through `compose.ts`, so its numbers can drift from the product's.
- Render's debug modes (charts, wake, level of detail) live inside the renderer
  and only the debug page turns them on.
- Large files: `ui/globe/globe.ts` 869 lines, `render/gunfire/puffs.ts` 728,
  `render/ship/form/hull.ts` 720, `ui/lobby/negotiation.ts` 708,
  `ui/lobby/ship.ts` 691, `ui/sea/hud.ts` 675, `render/water/wake.ts` 667.
- Four `console.info` diagnostics ship: load timings, the audio context, the
  ground bake and the trace mirror.
- `window.portolan` ships and exposes the trace ring and log book.
- Old guide line ids (`uncleSeat`, `berths`) are mapped in `RENAMED_LINES` so
  earlier saves load.
- CSS transitions, Web Animations, pointer-event time and the audio sample
  clock run outside the one clock.
- Not every commit in history was checked green; a bisect may land on one that
  fails.
- A tap on the corner within 450 ms of opening settings counts as meant for
  settings, so a quick tap on the X there does nothing.
- A tap on the pause button while the pause sheet is open lands on the sheet;
  the trace logs it as missed.
- The safe-area probe is a hidden div added to the UI layer the first time the
  insets are read and kept for the life of the page.
- Not covered by the hunt: real rotation (resizes stand in), multi-finger
  pinch, pixel output, audio and the iOS build.
