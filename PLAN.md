# Plan

The work on `architecture-clean` stops tonight, 29 November, when every item under **Do** meets its "done when" line and **Final checks** pass. The last commit deletes this file, `ARCHITECTURE.md` and `REPORT.md`; `README.md` carries the architecture and its limits, and the debrief is given in conversation.

## The bar

A rule is worth having when it gives a maintainer a failing check, a faster node test, or one place to look. A rule's exceptions sit in one table, each with a reason, and a check fails when an entry is stale. Nothing is left half converted: an item lands whole or stays off the branch.

## Do

| #   | Item                                | Done when                                                                                                                                                                                                                                                   |
| --- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A reason for every exemption        | Done.                                                                                                                                                                                                                                                       |
| 2   | Content folders                     | `CONTENT_IN` names `src/audio/sounds/` and `src/render/ship/form/`, each with the test that pins its output. A repo test fails if a pinning test is missing or does not load every file in its folder.                                                      |
| 3   | A composition root a test can build | `src/app/compose.ts` builds the app from values it is handed. `src/app/main.ts` only collects those values from the browser. A node test builds the whole app and steps it through launch, a lobby screen and the start of a race.                          |
| 6   | The guide's glow defect             | A node test that failed before the fix passes: a control the guide has lit reads as still once its glow has settled.                                                                                                                                        |
| 8   | The browser hunt                    | The hunt script has run on the final tree and on `ui-solid`. Every leftover is fixed at its cause with a node test, or named in the README's limits. The script stays outside the repo; the README says what a hunt checks so an agent can write one again. |
| 9   | The README                          | `README.md` gains a short breakdown of the architecture, marked as subject to change and not binding, and a list of the known inconsistencies and limits, each in a line or two. Written from the final lint tables after the freeze.                       |

`src/` freezes at 21:00. Item 3 lands whole by then or stays off the branch, and `main.ts` remains the root. The hunt's last run is on the frozen tree.

## Taken as it stands

The engine agent's committed work: tests for the sim tools and the command line, the tools it brought under the captured-state rule, and the splits of `src/sim/route.ts`, `src/sim/collision.ts` and `src/render/water/wake.ts`.

## Cut, named in the debrief as limits

- Dependency injection of the eight UI singletons. They stay in `MODULE_STATE_IN`, each with a reason, and `resetClock` stays.
- The tuning rule over `src/ui` and `src/app`. `TUNING_IN` stays the engine boxes; UI numbers follow `tokens.ts` by convention.
- The stylesheet timing audit.
- A rule that a record is written only by its own module; the tuning rule on `tools/`; splitting `src/math/sphere.ts` and `src/render/ship/kit.ts`; converting ship and sound numbers into tables; layout reads delivered as events.

## Final checks

- `npm test` passes; `npx vite build` and the demo build pass.
- `node tools/cli.ts match --seed N` gives `949a46ff`, `972ceeaf`, `f753377a` for seeds 1, 7, 42.
- The product and the debug page boot in headless Chromium with no console error.
- No merge commit; nothing pushed; `package.json` gains no script and no dependency.

## After this plan

No refactor starts without three things written down first: the bug class or unanswerable question it removes, a count of what its rule would flag, and one converted pilot file. A sweep that finds no defect and yields no new test in its first few files stops, and the limit is recorded.
