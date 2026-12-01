# Portolan: slides and write-up

Text for each slide, written to be read as the write-up as well. Bracketed notes like **[in your words: …]** mark places for what only the author can say. Every path cited here is tracked on `main` and links to its evidence.

Order: slide 1, then the live demo, then slides 2 to 8.

---

## 1 · What I built

**Portolan**: a seeded naval battle royale and team-management game for iPad.

- Dhruva Kumar · EID dk33388 · working alone
- Repository: https://github.com/dhruva-dk/game-portolan
- Commit presented: **`<fill in the SHA of the last push>`**

You own a two-ship racing team of sailing ships crewed by gulls in sunglasses. Each race is a five-minute, 80-ship battle royale on a small planet made from a seed: 40 teams of two. You steer one ship by hand. A hired driver, at first your Uncle, sails the other as a bot. Between races, in a lobby built round your ship, you hire a driver, a designer and a mechanic, develop ship parts and guns, and sign sponsors. The other 39 teams follow the same rules through a seeded policy.

**Who it is for and why I care:** **[in your words: who you built it for, and why this game]**

**What the demo will show** (live, on the iPad):

1. A career staged on the seed word `agentic`: the team Claude GP, five races into its first season, 8th of 40. It started rich, with level-88 parts and a repeater on each ship; a better hull design waits to be built.
2. The hiring screen. The team has released its driver and approached H. Brackgate (3 stars, gunnery 16), so he heads the shortlist.
3. The negotiation. I press Offer several times fast and then X. This is the screen from the debugging story. It used to drop those presses and land on the team with a driver whose signing was never shown. Now he is in the seat and the screen says so.
4. A race on that season's planet, `agentic/1/6`, at full length: full hull, and the storm at the season's own pace. The demo career has heard all of Uncle's tips, so none cover the screen.
5. The result and the standings after it.

The fallback is the laptop browser on the same build: `npm run dev -- --mode demo`.

---

## — Live demo —

---

## 2 · What I contributed

**Starting point.** An empty repository, begun on 16 October 2026 (first commit `a3536d0b`, 17 October). I made two attempts and set both aside; they are kept as the tags `agent-initial` and `pre-reset`. The game presented here was rebuilt from an empty tree at the tag **`reset` (`c38c9922`, 11 November)**. Since then: about 1,490 commits, 443 source files, about 71,000 lines in `src` and 48,000 in `tests`, and 1,491 tests that `npm test` runs in about 75 seconds.

**Libraries, as pinned in `package.json`:**

| Library | Version | Role |
|---|---|---|
| three.js | 0.187.0 | 3D rendering on WebGPU |
| Capacitor | 8.6.0 | wraps the web build as an iPad app |
| Vite | 8.3.8 | builds and serves the web app |
| TypeScript | 5.9.3 | the language, type-checked on every test run |
| Node's test runner | Node 22.18 or newer | runs the tests; no test framework |
| ESLint, typescript-eslint | 10.15.0, 8.74.0 | lint, including the architecture rules |
| Prettier | 3.6.2 | formatting |
| Playwright | 1.64.1 | draws the app icon only; it runs no tests |

There are no imported assets at `main`: every model, texture, sound and planet is generated in TypeScript. The early attempts did import textures and fonts, which is why a full clone is large.

**What changed, by component.** Sixteen folders in `src/`, each allowed to import only those beneath it (slide 3):

- `planet`: a seed becomes terrain with 45% land and one sea (decision 1).
- `sim`: one 80-ship match stepped at 30 Hz, with the bots and the storm.
- `career`: the season as a pure function of its state and a command, every random value a keyed draw on the seed (decision 2).
- `play`, `render`, `audio`: the race as the player sees and hears it.
- `ui/*` and `app`: the screens, and the code that wires them together.

**Who did what.** I worked alone with coding agents (Claude Code). The agents wrote the code. I set the requirements, played every change on the iPad and judged it there, chose between the alternatives the agents offered, asked for the checks, and pushed back when results looked wrong. Two examples: the land share in decision 1, which I chose by comparing contact sheets, and the offer bug on slide 6, which I found by playing.

**A case the starting point gets wrong.** My first requirement for the rebuild, on 11 November, was *"a significant portion of the world covered in land."* The first version built from `reset` scattered islands, which cover about 2% of the planet. That stayed the game's land until commit `598ddc51` (19 November).

| Check: land within 45% ± 1% of the planet, seeds 1 to 10 | Land | Passes |
|---|---|---|
| At `598ddc51^`, the island game | 1.6% to 2.4% | 0 of 10 |
| At `main`, the terrain | 44.5% to 45.5% | 10 of 10 |

The measurement samples 200,000 evenly spread directions on the sphere and counts those above sea level. One script runs unchanged in both trees. Evidence: [`evidence/islands/`](islands/README.md).

---

## 3 · Architecture

![The sixteen boxes](architecture/architecture.png)

`evidence/architecture/architecture.png`

![The career reducer and the headless sim](architecture/loop.png)

`evidence/architecture/loop.png`: commands from your taps and from the rival teams' policy go into the career reducer; your hands at sea, or headless a bot's, go into each step of the sim; the result goes back into the reducer as `RecordRace`.

- **The rule.** Each box imports only the boxes beneath it, and only through the files the `BOXES` table in `eslint.config.js` lists. An import that goes up or sideways fails `npm test`.
- **The bottom row is deterministic and runs in Node:** `math`, `livery`, `planet`, `sim`, `career`. It never reads a clock, and it reads `Math.random` only through what it is handed. That is why a whole race or a whole season can run headless in tests and tools, in about 10 seconds a race instead of minutes in a browser.
- **One clock.** The browser's frame callback ticks it, and everything that moves reads it.
- **The app is composed in one place.** `src/app/compose.ts` builds the app from values it is handed. `src/app/main.ts` only collects those values from the browser.
- **A race, end to end:** career seed → planet → match setup → simulation → result → `apply(RecordRace)` → the lobby shows the standings.

What `npm test` does not reach: everything from the snapshot onward, meaning the GPU, the shaders and the pixels (slide 8).

---

## 4 · Decision 1: one planet-wide height map, not placed islands

**The choice.** One height function over the whole sphere. The sea level is set so 45% of the planet is land. A repair step then joins every separate sea to the main one by a channel dug along the cheapest path, and fills the ponds it cannot reach.

**The alternative.** Keep the islands and arrange them into channels and chokepoints. The agent proposed this first.

**What I asked for, in order:**

1. 11 Nov: *"I want a significant portion of the world to be covered in land to make driving the ship feel interesting."*
2. 13 Nov: *"add more islands to the map to make navigation a bigger concern (it looks like just 2 islands there)."*
3. 18 Nov: the agent proposed shaping the islands into channels. I answered: *"the land was looking like terrible. If we move to about 50% land coverage … we don't want to script land, the land is generated randomly while ensuring full connections."*
4. The agent worked out that islands shaped one at a time and spaced apart reach about 2% land: *"Pushing to 50% means replacing the model, not raising its settings."* I asked for the terrain on a branch, to see it in the game.

**Evidence and the actual result.**

- **The prototype.** `32f3b84b` (18 Nov) made 36 planets: 40%, 45% and 50% land, with 220 m and 420 m features. Every one ended with one sailable sea. Before the repair there had been 10 to 66 separate seas.
- **50% to 45%.** I compared the contact sheets myself. 420 m features made one continent hold up to 99% of the land. At 50% the land clumped and the sea turned into a maze; 45% read better. `0c0d97db` set the defaults to 45% land and 220 m features.
- **Re-run today** on seeds 1 to 4 at 40%, 45% and 50% ([`shares-sheet.png`](terrain/shares-sheet.png)). Going from 45% to 50% the largest landmass grows on every seed: 34% → 87% of all land on seed 1, 29% → 34%, 54% → 63% and 25% → 39% on the others.
- **Over seeds 1 to 300** ([`evidence/terrain/`](terrain/README.md)):

| Check | Before the repair | After |
|---|---|---|
| Separate sailable seas | 29 to 85 (median 46) | exactly 1, on 300 of 300 seeds |
| Land within 45% ± 1% | 45.0% on every seed | 298 of 300 seeds (78 and 278 end at 46.1%, slide 8) |

- **On the demo's planet** ([`before-after-agentic-1-6.png`](terrain/before-after-agentic-1-6.png)): 59 separate seas became 1, through 58 channels dug and 63 ponds filled. On the left each sea before the repair has its own colour. On the right, red cells are dug and purple cells are filled.

**My response to the result.** On 19 November, on the iPad, I asked why the land was *"still just a few small islands on the map even though it should be about 45%."* The game was still using the islands; only the debug page showed the terrain. That led to `598ddc51`, which made the terrain the game's land. An audit then found that the island code could no longer be reached from the game, yet most simulation tests still ran on it. `6c5cfd6b` deleted it. The frame time was unchanged: 59.0 ms against 59.3 ms.

**Checks at `main`:**

- `tests/planet/terrain.test.ts:30`: land is its share of the planet, and the sailable sea is one body.
- `tests/planet/terrain.test.ts:44`: the same seed makes the same terrain, to the bit.
- `tests/planet/terrain.test.ts:49`: the distance to the coast is measured to a smooth contour.

**Commits:** `32f3b84b` prototype · `0c0d97db` smooth coast, 45% default · `7ef17121` a switch between islands and terrain · `b4a20738` terrain mesh · `598ddc51` terrain becomes the game's land · `6c5cfd6b` islands deleted.

**Side story.** The first prototype hung for 3 minutes at 100% CPU and 2.9 GB of memory. Distances were stored as 32-bit floats, rounding made each pass look like an improvement, and the loop never ended. 64-bit floats fixed it. The story is in the message of `32f3b84b`.

---

## 5 · Decision 2: one seed word decides everything generated

**The choice.** Every generated value is a keyed draw: a hash of the career's seed word and a name for the value.

```ts
draw(seed, ...keys) = hash01(seedOf(seed), seedOf(keys.join('/')))
draw('agentic', 'person', 163, 'level')
```

Nothing is consumed in order, so a value does not depend on what was generated before it. Each race's planet is the seed `agentic/<season>/<race>`. Inside a match, one generator starts from a match seed that is itself a keyed draw. `Math.random` is read once, in `main.ts`, and only to suggest a seed word. A lint rule fails on it anywhere else.

**The alternative.** Named random streams consumed in order, with a counter per stream saved in the career (`src/career/dice.ts` on the earlier attempt, tag `parked/manager`). Keyed draws were the agent's design (24 Nov), and I accepted it without debating streams against keys.

**What I asked for:**

1. 17 Oct, the first prompt: *"The whole game is seeded…"*
2. 20 Nov: *"how can all randomness be tied to a seed, and is it currently"*
3. 21 Nov: *"the seed determines the world and the nature of the bots… so you can see what seed 'dogdog' has in terms of bots"*
4. 21 Nov: *"how will we avoid overfitting to particular seeds like what happened last time"*

My reasons: seeds that can be shared, bots that differ by seed, and not tuning everything on one planet, which had happened before with planet 3.

**Evidence and the actual result.**

- **Order check** ([`evidence/seed/`](seed/README.md)). Does a person's draw stay the same when people are drawn in reverse, or when one of them is left out?

| Design | Result |
|---|---|
| Named streams (`parked/manager`) | **FAIL**: every value moves with the order, and leaving out one person shifts everyone after them |
| Keyed draws (`main`) | **PASS**: every value is the same in all three orders |

- **From a seed word to a duel** ([`evidence/duel/chain.png`](duel/chain.png)):
  - The seed `agentic` draws person 163, H. Brackgate: a level, a spikiness and a shape. The tool draws these again and checks them against the career the demo saves.
  - Those give his stats (gunnery 16, helm 14, nerve 13, territory 13, stormcraft 12, lookout 15).
  - The stats give his bot's temper: he notices at 236.8 m against Uncle's 60 m, reacts in 0.7 s against 2.1 s, and misses by 8.5 m at 100 m against 28 m.
  - In 40 duels in identical level-50 ships he wins 35 to 5, landing 61% of his shots against Uncle's 28%. Four of Uncle's five wins are Brackgate sunk by the storm.

![Seed to duel](duel/chain.png)

- **Same seed, same result** (in `npm test`):
  - `tests/career/draw.test.ts:22`: draws do not depend on the order they are made in.
  - `tests/career/new.test.ts:67`: the same seed gives the same career; different seeds differ.
  - `tests/career/end-to-end.test.ts:14`: three races with real matches, sailed twice in parallel workers, end in the same state. `:40` pins the career hash `4efd3413`.
  - `tests/sim/race.test.ts`: race hashes pinned for match 3 (`41c1be4a`), match 11 (`0eb248d0`) and match 23 on planet 8 (`d503a4ce`).
- **Speed-ups changed no result.** Performance work left every race hash unchanged, for example `c3b61fb1`, which took a step from 2.7 ms to 2.1 ms. Hashes moved only when the rules changed on purpose.

**My response to the result.** On 24 November I asked for *"some kind of comprehensive deterministic harness to test things independent of gui… and then the golden thing is unnecessary."* The recorded golden replays were removed in `b9fbb24c`, in favour of tests that run the same seed twice and compare. The hash pins came back on 29 November, as a safety net before large refactors.

**What "everything" does not cover:**

- The player's steering and choices are inputs, and they are not recorded.
- The league's teams and people are generated once and then saved. Only planets are generated again each race.
- Animation, sound and wall-clock timing are outside the seed.
- The same seed is only promised to give the same result within one JavaScript engine (slide 8).

**Commits:** `c2310114` keyed draws, landed with the career core at `3a66f264` (24 Nov).

---

## 6 · Debugging story: Offer pressed, nothing shown, driver hired anyway

**The symptom, as I reported it:**

- 27 Nov: *"when I tried to negotiate i had no idea what was going on"*
- 27 Nov: *"the ui is not staying in lock step with the career state… if all 3 offers are rejected I think the ui enters some kind of undefined state"*
- 28 Nov, looking back: *"rapidly pressing the offer button in the negotiation screen did not register any ui clicks, but exiting then the bot may have been hired."*

**The cause: two sources of truth.** The saved career and the screen each kept their own idea of what had happened, and which one the player saw depended on whether a tap or a timer came first.

1. Pressing Offer saved the signing into the career at once.
2. The screen then showed an hourglass on its own 520 ms timer. When that fired, it marked itself done and started a 1-second timer to close.
3. The Offer handler began with `if (!view || done || waitingFor) return;`, so for about 1.5 seconds every further press was dropped with no feedback. That was the "nothing happened" I kept pressing through.
4. Pressing X inside the first 520 ms closed the screen and cancelled the timer. The answer was never drawn, and I landed on the team screen with a new driver whose signing I never saw.

**How the cause was found, including the agent's wrong turns (27 Nov):**

- First it guessed two animation helpers were sharing elements. Then a stuck flag. Then the X button being rebuilt on each redraw.
- It could not reproduce the bug in Chromium or WebKit and said *"these bugs only show up on the iPad."* It withdrew a rewrite proposal: *"I overreached."*
- **What worked:** I had the agent add an on-device log of every tap, command, screen change and timer (`ccbe02ae`), so what happened on the iPad could be read back.
- **The first refactor kept the bug.** `ef001b94` and `ea1b9fad` moved the timers into one pure navigation function as deadlines (`answerAt`, `closeAt`). The browser check written next (`341cd8c2`) even listed *"closing during the wait for an answer drops the wait with the screen"* as expected behaviour.
- **The fix** came when I asked for a UI *"not susceptible to internal timers/animations and rock solid even against adversarial users."*

**The fix: `070b99fd`, "Navigation keeps no clock" (27 Nov).** Navigation keeps no timers. A signing offer closes the negotiation in the same step that signs the driver. The seal animation still plays on the way out, but a tap during it only skips it to its end. Nothing can be dropped, because there is no waiting state left to drop it in.

**The check, failing before and passing after** ([`evidence/offer/`](offer/README.md)):

| Test | At `070b99fd^` | At `070b99fd` |
|---|---|---|
| A signing offer leaves no talk for the X that follows | fails: the Close takes down a talk whose signing was never shown | passes |
| A burst of five offers is each applied or refused with its reason | fails: four are refused as `busy` | passes |

At `main` the same two tests run in `npm test` (`tests/app/lobby-nav.test.ts:261` and `:281`). One test drives the real negotiation screen: Offer, then X at once, lands on the team with the new driver in the seat (`tests/app/lobby-signing.test.ts:37`).

---

## 7 · Checks with an independent answer

The course asks for checks whose expected answer comes from outside the code: from hand work, a reference or published data.

**Bots, worked by hand from the stat table** ([`evidence/hand-worked/`](hand-worked/README.md), `tests/sim/bot/hand-worked.test.ts`, in `npm test`).

The design maps each stat from 1 to 20 onto a range in even steps: *value = value at 1 + (value at 20 − value at 1) × (stat − 1) / 19*. The two ships are placed a chosen distance apart along a great circle, so their distance comes from geometry. The lanes of open water and the land between ships are found by searching the planet, not by the bot's own sight code. Each case runs on three match seeds.

| Lookout | Notice range, by hand | Ship 5 m inside | Ship 5 m outside |
|---|---|---|---|
| 1 | 60 + 240 × 0/19 = 60 m | seen, 3 of 3 | not seen, not fired on, 3 of 3 |
| 10 | 60 + 240 × 9/19 = 173.7 m | seen, 3 of 3 | not seen, not fired on, 3 of 3 |
| 20 | 60 + 240 × 19/19 = 300 m | seen, 3 of 3 | not seen, not fired on, 3 of 3 |
| 10, land between, 120 m | inside the range, but blocked | not seen, 3 of 3 | — |

| Nerve | Breaking point, by hand | At 80% hull | At 25% hull |
|---|---|---|---|
| 1 | 60% − 45% × 0/19 = 60% | stays, 3 of 3 | flees, 3 of 3 |
| 10 | 60% − 45% × 9/19 = 38.7% | stays, 3 of 3 | flees, 3 of 3 |
| 20 | 60% − 45% × 19/19 = 15% | stays, 3 of 3 | stays, 3 of 3 |

The first version of the sight test failed. It had put a ship along a bearing where the sea ended before 170 m, so the ship sat on land, and the bot was right not to see it. The test now finds a lane of open water long enough for each range.

**Territory, against the spherical-cap formula** ([`evidence/planted-bug/`](planted-bug/README.md)). A ship sails a loop of angular radius θ round a pole, which claims the cap inside it. `tests/sim/territory.test.ts:166` compares the claimed area with 2πR²(1 − cos θ), on loops crossing one face, four face edges and a corner of the cube-sphere grid. Planting a bug that counts each claimed cell at 90% of its area makes 10 of the 16 tests in the file fail. Restored, all 16 pass.

---

## 8 · What remains

**A case that still fails: seed 78.** Over seeds 1 to 300, every planet ends with one sea, but seeds 78 and 278 end at **46.1% land**, outside the 45% ± 1% the terrain test asks for. The sea level is set to give 45% before the repair, and filling ponds then adds land. Nothing sets the level again afterwards. The test checks only seeds 1 and 2, so it passes. The fix is to set the sea level again after the repair, or to count the filled ponds in the first place. [`evidence/terrain/`](terrain/README.md)

**Hiding pays.** Over 40 first races, the player's ship given no input at all finished **28th of 80 at the median**. The same ship sailed by a bot with every stat at 10 finished **52nd**. The motionless ship did better in 26 of the 40 races, and its five best finishes (3rd, 8th, 9th, 9th, 10th) were races in which it took no damage and the storm sank it, between 169 and 203 seconds in. Place is the order ships sink in, and a ship nobody finds lasts until the storm. I first saw this by hand: I stopped in an enclosed lagoon with the starting ship and finished 4th. [`evidence/passive/`](passive/README.md)

**What the checks do not establish:**

- **Node against the iPad.** The tests run in Node; the game runs in WebKit on the iPad. A seed's race could come out differently in the two, because `Math.sin`, `cos`, `atan2` and `exp` may differ in their last bits between engines. An earlier attempt measured exactly that on 15 November, and the check that found it was not carried into the rebuild. [`evidence/engine-gap/`](engine-gap/README.md)
- **The screen.** `npm test` stops at the snapshot the renderer draws from. The GPU, the shaders and the pixels are checked by nothing, and the screens only on a stand-in DOM.
- **Saves.** A save that cannot be read is treated as no save. A new career started then is saved over both the save and its backup.

**The next test: driver quality against place.** Run balanced 80-ship matches with drivers spread evenly across the star scale, 0 to 5 stars in half-star steps (11 levels), in identical ships, and plot the average finishing place at each level. The claim to test: **the average place improves with every half star**. Add a ship given no input as a twelfth entry. Given the hiding result above, I expect the low end to fail: a 0-star bot may finish no better than a ship left still.

---

## Checking the citations

Every file this deck cites is tracked on `main`:

```sh
for f in evidence/islands/README.md evidence/architecture/architecture.png evidence/architecture/loop.png \
  evidence/terrain/README.md evidence/terrain/shares-sheet.png \
  evidence/terrain/before-after-agentic-1-6.png evidence/seed/README.md \
  evidence/duel/chain.png evidence/offer/README.md evidence/hand-worked/README.md \
  evidence/planted-bug/README.md evidence/passive/README.md evidence/engine-gap/README.md \
  tests/planet/terrain.test.ts tests/career/draw.test.ts tests/career/new.test.ts \
  tests/career/end-to-end.test.ts tests/sim/race.test.ts tests/app/lobby-nav.test.ts \
  tests/app/lobby-signing.test.ts tests/sim/bot/hand-worked.test.ts \
  tests/sim/territory.test.ts eslint.config.js src/app/compose.ts src/app/main.ts \
  src/career/apply.ts src/sim/step/step.ts src/app/launch.ts; do
  git ls-files --error-unmatch "$f" > /dev/null || echo "NOT TRACKED: $f"; done
```
