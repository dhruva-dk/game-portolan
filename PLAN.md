# Plan

The work on `architecture-clean` stops when every item under **Do** meets its "done when" line and **Final checks** pass. This file is deleted in the last commit; what is left moves to `REPORT.md`.

## The bar

A rule is worth having when it gives a maintainer a failing check, a faster node test, or one place to look. Ceremony is accepted when it makes the code easier to defend, test or keep consistent. A rule's exceptions sit in one table, each with a reason, and a check fails when an entry is stale.

## Do, in this order

| #   | Item                                | Done when                                                                                                                                                                                                                                                                                                             |
| --- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A reason for every exemption        | Every entry in every exemption table in `eslint.config.js` has a written reason, and a repo test fails on an entry with no reason or one its file no longer needs.                                                                                                                                                    |
| 2   | Content folders                     | `CONTENT_IN` names `src/audio/sounds/`, `src/render/ship/form/` and each folder of UI drawings, each with the test that pins its output. A repo test fails if a pinning test is missing or does not load every file in its folder. No number in these folders is converted.                                           |
| 3   | A composition root a test can build | `src/app/compose.ts` builds the app from values it is handed. `src/app/main.ts` only collects those values from the browser. A node test builds the whole app and steps it through launch, a lobby screen and the start of a race.                                                                                    |
| 4   | Dependency injection                | `compose.ts` makes the clock, timers, tap gate, page, beats, still check, trace and id counter once and hands them down. `MODULE_STATE_IN` is empty and removed. `resetClock` no longer exists.                                                                                                                       |
| 5   | The tuning rule over the UI         | Every inline number in `src/ui` and `src/app` is either a drawing in a content folder (`src/ui/draw`, or a box's own drawing folder when the drawing needs that box's types) or a named entry in a table. `TUNING_IN` covers all of `src/`. A number exported from outside a table or content folder is a lint error. |
| 6   | The guide's glow defect             | A node test that failed before the fix passes: a control the guide has lit reads as still once its glow has settled.                                                                                                                                                                                                  |
| 7   | Stylesheet timings, read only       | `REPORT.md` lists each duration that lives in a stylesheet and whether code waits on it. Code changes only where this shows a defect, with a test.                                                                                                                                                                    |
| 8   | The browser hunt                    | The hunt script has run on the final tree and on `ui-solid`. Every leftover is fixed at its cause with a node test, or listed in `REPORT.md`.                                                                                                                                                                         |
| 9   | The documents                       | `ARCHITECTURE.md` is at most two pages and states only what a check enforces. `REPORT.md` says what changed, what was left and what is still unclean. This file is deleted.                                                                                                                                           |

Item 3 comes before 4 because the root must take values before it can hand them down. Item 2 comes before 5 because 5 moves drawings into a content folder. Nothing in `src/` changes after item 8 starts.

## In flight, taken as it stands

The engine agent stops at 19:40 on 29 November. Whatever it has committed with the tests passing is integrated before item 8: `tools/` under the captured-state rule, tests for `tools/sim/log.ts`, `tools/sim/metrics.ts`, `tools/sim/world.ts` and `tools/cli.ts`, and the splits of `src/sim/route.ts`, `src/sim/collision.ts` and `src/render/water/wake.ts`. Nothing here is extended.

## Dropped, recorded in `REPORT.md` as limits

- A rule that a record is written only by its own module. The sim step writes its state in place by design.
- The tuning rule on `tools/`.
- Splitting `src/math/sphere.ts` and `src/render/ship/kit.ts`.
- Converting ship and sound numbers into tables.
- Layout reads delivered as events.

## Final checks

- `npm test` passes; `npx vite build` and the demo build pass.
- `node tools/cli.ts match --seed N` gives `949a46ff`, `972ceeaf`, `f753377a` for seeds 1, 7, 42.
- The product and the debug page boot in headless Chromium with no console error.
- No merge commit; nothing pushed; `package.json` gains no script and no dependency.

## After this plan

No refactor starts without three things written down first: the bug class or unanswerable question it removes, a count of what its rule would flag, and one converted pilot file. A sweep that finds no defect and yields no new test in its first few files stops, and the limit is recorded.
