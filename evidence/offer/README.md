# Offer then Close: evidence that the regression tests catch the old bug

Commit 070b99fd ("Navigation keeps no clock") changed how a signing offer ends a negotiation. Before it, the nav kept `answerAt` and `closeAt` deadlines on the negotiation frame. A signing Offer was applied to the career straight away, but the negotiation stayed open until a `Tick` passed those deadlines. A Close sent in that window popped the negotiation and dropped the pending answer, so the player landed on the team with a driver signed whose signing they never saw.

The tests added on this branch, in `tests/app/lobby-nav.test.ts` and `tests/app/lobby-signing.test.ts`, are written against today's API. The nav API at 070b99fd^ is different: `src/app/nav.ts` instead of `src/app/lobby-nav.ts`, and `navigate(world, event, now)` takes a time. So `old-test.ts` restates the two nav tests against that older API. The file is copied into an old checkout to run there. It is named so that `npm test` here never picks it up, and `npm run check` only covers `src`, `tests` and `tools`, so it is not linted, formatted-checked or type-checked here.

## Files

- `old-test.ts`: the two nav tests, restated for the old API.
- `before-fix.txt`: what `node --test` printed at `070b99fd^` (87374d2d). Both tests fail.
- `at-fix.txt`: what `node --test` printed at `070b99fd`. Both tests pass.

## What the failures show

- Offer then Close, at 070b99fd^: after the signing Offer the stack is still `team,negotiation` with the driver already seated, and the Close that follows reads `close negotiation`. That Close takes down a talk whose signing was never shown. At 070b99fd the Offer leaves just `team`, and the Close closes the team.
- A burst of five Offers, at 070b99fd^: the first goes in and the other four are refused by the nav with `busy` while the first answer is still pending. At 070b99fd, the refused and the countered offers both go in, the signing offer goes in and closes the talk in that same step, and the two offers after it are refused with `seat`.

At the nav level the old code refused the extra offers out loud with `busy`. The silent drop happened in the old negotiation screen (`src/ui/lobby/negotiation.ts` at 070b99fd^, the `if (!view || done || waitingFor)` guard, which only traced `offer skipped`). The ported nav test does not drive that screen.

## Reproduce

From a checkout of this repository:

```sh
git worktree add --detach /tmp/portolan-before 070b99fd^
git worktree add --detach /tmp/portolan-at-fix 070b99fd
(cd /tmp/portolan-before && npm install)
(cd /tmp/portolan-at-fix && npm install)
cp evidence/offer/old-test.ts /tmp/portolan-before/tests/offer.test.ts
cp evidence/offer/old-test.ts /tmp/portolan-at-fix/tests/offer.test.ts
(cd /tmp/portolan-before && node --test tests/offer.test.ts)
(cd /tmp/portolan-at-fix && node --test tests/offer.test.ts)
git worktree remove --force /tmp/portolan-before
git worktree remove --force /tmp/portolan-at-fix
```

The first run exits 1 and the second exits 0. The outputs here were captured with Node v26.11.1. The paths in the stack traces are those of the scratch checkouts used at the time.

## Where the old flows expected this

At 070b99fd^, the browser flows in `tools/flows.ts` listed closing during the wait as expected behaviour:

- `tools/flows.ts:313`: `name: 'closing during the wait for an answer drops the wait with the screen',`
- `tools/flows.ts:419`: `name: 'closing during the hold after signing leaves the signing done',`

The first of these already appears at 341cd8c2, the commit that introduced the flows, as `tools/flows.ts:230`.
