# Architecture

Sixteen boxes under `src/`, one folder each. An arrow is permission to import and names the files the importer may enter through. `npm test` checks everything here: the tables are in `eslint.config.js`, the repository checks in `tests/repo/`.

## The boxes and what crosses each arrow

A box imports only boxes below it in this table.

| Box and job | What it takes from below |
|---|---|
| `app`: the composition root (`main.ts`), the three scenes, saving | **career**: `apply`, state, commands, views. **play**: the game maker, status, chart, cameras. **render**: the frame maker, snapshot types. **sim**: setup, rules, result. **planet**: the world maker, seeds, sky. **audio**, **ui**: their makers. |
| `ui/lobby`: the career screens | **career**: `commands.ts` and `views/` only, so a screen names a command and reads a view but cannot apply a change. Chart types from play; the eye type and sail marks from render. `ui/widgets`, `ui/globe`, livery, math. |
| `ui/sea`: the race HUD, touch input, pause | **play**: `deed.ts`, `status.ts`, `thumbs.ts`, types and read-only values, so the HUD cannot step the game. `ui/widgets`, `ui/guide`, `ui/globe`, render's `Sea` type, sim gun kinds, planet cells, math. |
| `ui/globe`: the planet view | The `Status` and `Planet` types from play and planet; the eye and storm types and the eye's aim from render. math. |
| `ui/guide`: the guide's state and bubble | `ui/widgets`: `speech-bubble.ts`. |
| `ui/widgets`: buttons, sheets, lists, fields | The `Livery` type. |
| `ui/base`: clock, timers, touch, page, trace, motion tokens | `ui/draw`: `ink.ts`. |
| `ui/draw`: SVG ink, glyphs and marks, as strings | livery tables, render's `Sea` type, math. |
| `audio`: sound | **play**: deeds and status. **render**: the snapshot. sim gun kinds, math. |
| `play`: one race as the player has it; steps the sim, fills the snapshot, moves the camera | **sim**: the engine handle (`engine.ts`), read surface, setup, match flow, depths, meter tables. **render**: `snapshot.ts` only, the types it fills. **planet**: land, coastlines, cells, swell. livery, math. |
| `render`: draws a snapshot with three.js | **sim**: `read.ts`, `pose.ts`, `gun-kinds.ts`. **planet**: land, lattice, sea spectrum, sun, wind. livery, math. |
| `career`: the season; state, commands, `apply`, views | **sim**: the setup it hands a race and the result it gets back. **planet**: `seeds.ts`. livery, math. |
| `sim`: one match on a fixed step | **planet**: the cell grid, the `Planet` type, the swell. math. |
| `planet`: the seeded world; land, sea, sky | math. |
| `livery`: dye, pattern and emblem tables | math: colour. |
| `math`: sphere geometry, scalars, colour, noise, seeded random | Nothing. |

Only `ui/draw` and `ui/base` are taken whole, by the `ui` boxes above them; `app` takes `ui/base`. Tooling is outside `src`: `tools/` holds the developer harness (`tools/app/debug.html`, with its own root) and the command-line tools, `tests/` the node tests, each by box.

## Rules and the checks that enforce them

| Rule | Check |
|---|---|
| A file imports another box only through the files its box's row lists. `src` imports nothing outside `src`. | eslint `boxes/imports`, table `BOXES` |
| The boxes form no loop. No arrow has more than nine entries (a file, or the folder `career/views/`). Every entry is used. | `tests/repo/boxes.test.ts` |
| No file reaches itself through the values it imports. | `tests/repo/cycles.test.ts` |
| Every name `src` exports is used; one no `src` file uses is tested in its own box; none is there only for a tool. | `tests/repo/exports.test.ts`, `tools-only.test.ts` |
| One composition root: the frame loop, stage, saves, settings, play service and audio are made only in `app/main.ts`, the game and touch input only in `app/play-service.ts`, a guide only in the two scenes. | `boxes/imports`, table `BUILT_ONCE` |
| One clock: timers, animation frames, `performance` and `Date` are used in four files only, and only `app/frames.ts` ticks the clock. Pointer-event time is read in one file, the audio sample clock in one. | `no-restricted-globals` (`WALL_TIME_IN`), `boxes/sources`, `BUILT_ONCE` |
| Randomness is seeded: `Math.random` is read only in `app/main.ts` and handed down. | `boxes/sources` |
| A module keeps no state: no `let`, `var` or `new` at its top except a lookup built from its entries, and no module-level literal written after it is made. The eleven exceptions are named in `MODULE_STATE_IN`. | `boxes/state`, `tests/repo/written.test.ts` |
| three.js is imported only in `render`, `app/stage.ts` and `app/frame-meter.ts`, with no render hooks, private members or patched classes. | `boxes/imports` (`THREE_IN`), `no-restricted-syntax` |
| UI code reads layout (element boxes, computed style, window, scroll and text size) only in nine named files. | `no-restricted-syntax` (`LAYOUT_EXEMPT`, `LAYOUT_READ_IN`) |
| No `any`, `@ts-ignore`, type assertion in `src` or inline lint switch; the compiler is strict. | eslint, `tsc` |
| No comments in `src`, `tests` or `tools`. | `tests/repo/comments.test.ts` |
| No identifier, file name, trace or timer channel uses a word of the nautical voice. | `tests/repo/voice.test.ts` |
| Every folder under `tests` and `tools` names a box; a box's tests reach only that box and those beneath it. | `tests/repo/layout.test.ts` |
| A match's hash for three setups equals its hash on `ui-solid`; stepping the sim by hand gives the match the product runs. | `tests/sim/race.test.ts`, `match-state.test.ts` |
| Pinned to the byte: what play hands to drawing over a scripted race; all 46 sounds; the gunfire puffs. | `game.test.ts`, `sounds.test.ts`, `puffs.test.ts` under `tests/` |
| The pure reducers: clock, tap gate, list scrolling, guide, lobby navigation, race screen, career `apply`. | `tests/ui/*`, `tests/app`, `tests/career` |
