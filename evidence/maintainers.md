# Notes for maintainers

Facts about the code that matter when changing it but not when playing or
grading it. `overview.md` keeps the limits a player or reviewer would meet.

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
- The browser hunt (a script kept outside the repo that taps through the
  screens in a real browser) does not cover real rotation (resizes stand in),
  multi-finger pinch, pixel output, audio or the iOS build.
- The code carries no comments, by the rule in `CLAUDE.md`: comments go stale.
  `tests/repo/comments.test.ts` enforces it, and commit messages carry the why.
