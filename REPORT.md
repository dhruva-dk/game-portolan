# Report

Branch `architecture-clean`, cut from `ui-solid` (13d3023b). 255 commits, nothing pushed, no merge commits. No npm script or dependency was added; three script paths changed because files moved (`tools/cli.ts`, `tools/app/ios/cli.ts`, the test glob). `ARCHITECTURE.md` states the rules and the check behind each; this file says what changed, what was left and what is still unclean.

State at the last commit: `npm test` passes (two type checks, eslint with no warnings, prettier, 1251 node tests); `npx vite build` and `npx vite build --mode demo` succeed.

## What changed and why

**Layout.** `src/world` (27 files doing five jobs: vector maths, land, sea, sky, liveries) is gone. It became `math` (7 files, imports nothing), `planet`, `livery` and `sim/pose.ts`. `src/ui` became seven boxes: `draw` (strings of SVG), `base` (clock, timers, touch, page, trace), `widgets`, `guide`, `globe`, `lobby`, `sea`. `tests/` was 130 flat files and is one folder per box; `tools/` likewise. The reason is the brief's: a folder does one job and a file's box and job can be told from its path.

**Sim.** `engine.ts` was an 829-line closure holding the whole match. The match is now a named record, `SimState` (`src/sim/match-state.ts`), stepped by `stepSim(state, hands)` (`src/sim/step/step.ts`, one file per phase beside it) and read through `viewOf` (`match-view.ts`). `engine.ts` is the 86-line door play enters by. Tuning is in `sim/tuning.ts` and `sim/bot/tuning.ts`. A test or a tool can now build, step and read a match without hooks in the product: `tests/sim/match-state.test.ts` steps it by hand and gets the same match.

**Play.** `play/player.ts`, a grab-bag of types, is split into `thumbs.ts`, `status.ts`, `deed.ts` and `chart.ts`. What play holds between frames is values changed by pure functions: `PlayParts` (`parts.ts`) gathers the dressing, wrecks, the deed log, the held sea and the idle teammate; `frame-state.ts` holds the frame's state and its transitions. The chart and depth workers are each a pure answerer tested in node plus a binding of a few lines.

**Render.** Everything play hands to drawing is `render/snapshot.ts`; render enters the sim through three read-only files. Tuned values moved into a `tuning.ts` per folder (gunfire, land, loot, post, ship, sky, water). three.js is imported only here and in two app files.

**Career.** Already the target shape, so little changed: the guide's line ids moved to a leaf file (`guide/said.ts`) so checking a command no longer loads the whole script and the box has no import cycle; `lookup.ts` was split by idea; staging fixtures moved to `tools/career`.

**UI and app.** Decisions moved out of views into pure reducers, each tested in node:

| Reducer | File | Test |
|---|---|---|
| The clock's schedule | `src/ui/base/clock.ts` | `tests/ui/base/clock.test.ts` |
| The tap gate | `src/ui/base/tap-gate.ts` | `tests/ui/base/tap-gate.test.ts` |
| List glide, bounce and fling | `src/ui/widgets/scroll.ts` | `tests/ui/widgets/scroll.test.ts` |
| The guide: lines heard, taps, looks, replays | `src/ui/guide/guide-state.ts` | `tests/ui/guide/guide-state.test.ts` |
| Lobby navigation | `src/app/lobby-nav.ts` | `tests/app/lobby-nav.test.ts` |
| The race screen: phase, pause sheet, map | `src/app/race-screen.ts` | `tests/app/race-screen.test.ts` |

The lobby scene was one 752-line file (`ashore.ts`); it is now the navigation reducer, a store, a presenter that compares the shown world with the new one, and a 203-line scene that wires them. The pause sheet and the globe keep no state of their own; they draw from the race screen's state.

**One clock.** At the start, timers, animation frames and `performance.now` were called 93 times in 36 UI and app files. Now `src/ui/base/clock.ts` is a pure schedule with one holder, ticked only by `src/app/frames.ts`; everything else waits through `ui/base/timers.ts` (named, traced waits) or `still.ts` (which waits for an element's own animations). Lint bans the wall-time names outside four files.

**One composition root.** `src/app/main.ts` builds the frame loop, stage, saves, settings, play service, audio and the new-career service once and hands them to exactly one scene. Lint lists each maker and the one file allowed to import it.

**Tooling apart.** The debug harness was `src/app/debug.ts` and friends, reached by `?debug` on the product page. It is now its own page (`tools/app/debug.html`) with its own root (`tools/app/main.ts`); the production bundle contains none of it, and lint rejects any import from `src` to outside `src`. Product types no longer carry members only the harness called (`Match.state`, `Game.match`, `holdHelm`, placed starts, the sim's lap timer and handed sights): the harness builds the parts itself and keeps the handles. Fixtures that lived in `src` (`evenSetup`, the staged careers, six helpers) moved to `tools/`.

**Names.** "Uncle" was in 50 source files; in code it is now the guide, and remains only in text the player reads and in saved ids. Nautical words left identifiers: moored became idle, soundings a depth ask and its answer, berths spawns and places, aboard manned, astern reverse. A repository check holds a word list against identifiers, file names and trace channels.

**Checks.** The custom eslint plugin `boxes` (in `eslint.config.js`) and the checks in `tests/repo/` are new; `ARCHITECTURE.md` lists them. A cold audit by the agent that did not write each half found holes in the first version of several checks (computed access to `Math.random`, namespace imports of a maker, a test import hiding a tool fixture, stale table rows); those were closed.

## How behaviour was held

- **The match hash.** `tests/sim/race.test.ts` kept its hash from `ui-solid` (41c1be4a) and gained two more setups whose hashes were computed on the `ui-solid` tree first (0eb248d0, d503a4ce). The command-line match gives the same hash on both trees for seeds 1, 7 and 42.
- **Pins added before rewriting.** A fingerprint of what play hands to drawing over a scripted lobby, race and ending (`tests/play/game.test.ts`, 320fc375); the samples of all 46 sounds, byte-identical to `ui-solid`; the bytes the gunfire puffs lay; exact bits of the sphere functions before their scratch arrays went.
- **Tuning and motion values.** After each round the multiset of numeric literals per folder was compared with the round before, and every difference traced to a move, a dead-code removal or an index. One real change was caught this way (a harness backdrop gradient flattened) and restored byte for byte.
- **The headless hunt.** See below.

## The headless hunt

A throwaway Playwright script outside the repo drove headless Chromium with WebGPU against the harness page and the demo build: 157 cases and 416 probes on the harness, plus one demo case of 5 probes. It opens each lobby screen at four career stages and closes it three ways, re-taps while screens open, close and animate, runs the guide's lines, result and winter flows, a race with pause, settings, map, sinking and forfeit, a new career, and resizes, hides, freezes and throttles the page and fails saves. Each probe checks console errors and throws, that the page's animations settle within ten seconds, elements left mid-opacity or mid-transform, leftover transition classes, named timers still pending, the navigation state, and the tap doctor's lines. The same script ran against the first commit that has the harness page (c0f10bd3, before the UI rewrite) as the base.

Final run, on the last code commit (ccfd79e2), with the base run again by the same script:

| | Head | Base |
|---|---|---|
| Cases / probes | 157 / 416 | 157 / 413 |
| Console errors / throws | 0 / 0 | 0 / 0 |
| Probes with something left behind | 5 | 32 (27 a guide bubble stuck folding) |
| Tap-doctor trouble lines | 2 | 5 |
| Demo build | 5 probes, 0 errors | the same |

Head's five leftovers are all in the base too (three probes taken mid-burst on the ship screen, two bubbles caught mid-fold just after a tap), and so are its two trouble lines (a tap on pause while already paused, which the overlay covers). The remaining head-only differences are timing: a 450 ms tap guard decides a close that the probe sends at 432 ms on one run and 533 ms on the other; the guide's beat no longer runs about 18 ms late per beat as it did on `setTimeout`, so two bubbles appear one probe earlier; and five timers show as pending only at head because the base did not trace them. The SVG of every lobby screen was also compared between runs: identical apart from the phase of a glow and generated ids.

Defects found and fixed at the root:

| Defect | Cause | Fix |
|---|---|---|
| The guide's first line on the paper differed from the base in 2 runs of 9 | The new clock returned the last tick's time between frames, so a wait set after a long task counted from a stale moment | `frames.ts` hands the clock its time source (6b586c68) |
| The guide's looks drifted off the base's beat | Each look re-armed from the frame it landed on | Looks keep a beat from when they were first due (43e3b41e) |
| A tap during the rest after a result page moved on instead of finishing | The rest was lost in the clock rewrite | `landing.ts` waits for a third end (178e13e2) |
| A closed planet left a timer pending; a quick reopen slipped its card in twice | The slip timer was never cancelled | Cancelled on close and reopen (ef937baf) |
| The paper kept its tossed page in the hidden paper (also in the base) | The page was removed on a timer, not when the toss ended | Removed when the toss is still (9ca3efab) |
| Taps on the new-career text fields were reported dead (also in the base) | The tap doctor did not know the browser answers them | Fields are left to the browser (5ba49feb) |
| A guide bubble left "folding" in 27 probes of the base | Bubble state lived in the DOM | Gone with the pure guide state; never seen at head |

Not driven: real device rotation (simulated by resizes), multi-finger pinch, pixel-stable WebGPU frames, audio output, the iOS build, a sinking by real gunfire (the harness's sink was used).

## What was left, and why

- **The sim step writes `SimState` in place.** `stepSim` is not a function from state to new state; a fresh state per ship per tick at 60 Hz was judged not worth it. The record is named and typed, only the sim's own step files write it (lint lets no other box import them), and the hashes test it. Tally, territory, orders and the bots keep their own internal state inside the record.
- **The per-frame drawing pool** (`play/draw-list.ts`) reuses its slots. Fresh objects each frame measured about 16 times more young-generation collections (1338 against 82 over 400k frames).
- **Named module state.** Eleven files are on `MODULE_STATE_IN`. Eight are one-per-document holders in the UI: the clock's schedule, the pending timer names, the trace's ring and watchers, the tap gate and its registered acts, the viewport, a per-element table for `still.ts`, the sound sink for beats, and the SVG id counter in `ui/draw/ink.ts`. Three are built once and then only read: the planet's cell centres (9.0 MiB, built in about 21 ms), the ship mesh cache and the ship's cut canvas in render.
- **Three scratch removals cost a little.** Of the module-level scratch vectors removed from twelve engine files, most got faster (a sim step went from about 240 to 219 µs), but the lobby camera, the sinking pose and the sun's place are 4 to 22 ns slower per call, at a few calls per frame. Kept.
- **Render's debug modes** (`SeaShows` 'charts' and 'wake', `FrameOptions.lod` and `extras`) stay inside the renderer and only the harness turns them on. Drawing them from outside would need render to hand out its scene, water material and fleet, a wider door than four options.
- **A guide is built per scene**, not once: the lobby's and the race's differ in host and rules and are never alive together. Lint names the two scenes.
- **`engine.ts` re-exports** what play may take from five sim files. It is the door, kept on purpose.
- **Words kept.** The parts of a ship (hull, mast, sail, deck, stern, keel, helm) name the thing itself. `afloat` is plain English. Saved ids (`uncleSeat`, `berths`) are unchanged so saves still load. Text the player reads is untouched.
- **Time outside the clock by nature.** CSS transitions and Web Animations run on the browser's clock; `still.ts` waits for them. A pointer event's own time is used for fling and spin velocity, read in one file. The audio context keeps the sample clock.
- **A hidden tab pauses the clock.** Timers fire only on the frame loop's tick, and a hidden tab runs no frames, so nothing fires while hidden and everything due fires on the first frame back. On `ui-solid` the same waits were `setTimeout`s, which a browser still runs (throttled) in the background. This is read from the code and the clock's tests; a truly hidden tab could not be produced under headless Chromium.
- **`window.portolan`** remains in the product: it reads the in-app trace ring and log book, which ship as diagnostics. The lobby's two extra hooks on it were removed.
- **The demo build** (`src/app/demo.ts`, one career maker in `src/career/raced.ts`) is a shipped build mode, so it stays in `src`.
- **Shape and recipe numbers** stay where the shape is: hull and rig geometry, shader maths, the sound recipes, the coordinates of drawn cards and marks. Only tuned values went to tables.
- **`?debug` on the product page is gone**, as is the minimap's developer cost readout. Use `tools/app/debug.html`.
- **The bench repeats the race scene's wiring** (`tools/app/bench.ts`) because it stages over parts it holds; sharing would mean extracting the scene's core.

## What is still unclean

1. **Most DOM code is loaded by no node test.** By file, roughly: ui/lobby 22 of 23, ui/sea 11 of 17, app 15 of 31 (including `main.ts`, both scenes, `play-service.ts`), ui/widgets 7 of 14, ui/globe 3 of 4. No test in the repo draws a frame either. The headless hunt is the evidence for these, and by instruction it lives outside the repo, so nothing in `npm test` would catch a broken screen. Smallest fix: a test that boots `tools/app/debug.html` headless and fails on a console error (Playwright is already a dev dependency), then keep moving decisions into reducers.
2. **Views still hold state.** About 130 closure `let`s in 49 view files, mostly drawn caches and animation handles. The module-state rule reads module tops only.
3. **`PlayState` is a closure type** (`ReturnType<typeof createState>` in `play/matches.ts`), not a written interface; the standings memo lives inside it. The same pattern names about twenty other types.
4. **Nothing checks that tuning lives in tables.** The literal comparison was a script outside the repo. Inline numbers remain in sim (about 90), planet (about 300) and `play/camera-shake.ts`.
5. **Lint reaches `src` only.** The box, state, source and wall-time rules do not run on `tools/`; tools reach inside boxes (`tools/sim` steps the sim's phase files).
6. **Holes that remain in checks.** `BUILT_ONCE` checks who imports a maker, not how often it is called. The arrow limit counts entries, so `career/views/` is one entry for many files (app reaches about 21 career files through 9 entries). Five UI files are exempt from the layout-read rule as whole files. The voice check does not read test titles or strings, and about 30 test titles still use sea words. The written-literal check cannot see a literal stored in an object field, or returned and written by its caller. `resetClock` is exported for tests only.
7. **Behaviour pins are narrow.** Three match setups and one play script. Render's per-frame code and all shaders are pinned by nothing but the hunt and the eye.
8. **Large files.** `render/ship/hull.ts` 719 lines, `ui/globe/globe.ts` 673, `ui/widgets/card.ts` 610, `render/water/wake.ts` 609, `render/gunfire/puffs.ts` 609.
9. **Four `console.info` lines** remain in the product (`render/load.ts`, `audio/audio.ts`, `app/stage.ts`, and the trace's mirror): load timings, the audio context, the ground bake. The base had the same kind and they were kept.
10. **A reader that keeps a `ShipDraw` past its frame sees it change**; the pool's lists are typed `readonly` but nothing stops it.

## Not verified

A real iPad and real touch, the iOS build, audio output, frame rate on device. The vite build warns about chunk size, as it did before.

## How the work was done

One settled layout first, then two agents with disjoint ownership (engine boxes; UI and app) on their own worktrees, integrated by rebase after each round with the same checks every time: literal comparison per folder, no golden removed, no comment added, full `npm test`, both builds, match hashes against `ui-solid`. Each agent audited the other's half cold; the findings above that could be fixed were, and the rest are listed.
