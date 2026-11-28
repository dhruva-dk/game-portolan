# Making the game intelligible

Branch `intelligible`, cut from `ui-solid` at 87374d2d. Rebase onto `ui-solid` as it moves; never merge.

The game currently explains almost nothing, and the little it does explain also hides features. This plan:

1. removes every UI gate,
2. rebuilds Uncle so his bubbles show the moment their trigger fires, never wait on one another, close when the player acts, and can be replayed or reset,
3. replaces every stat threshold (the arbitrary starting values for driver traits) and every career cutoff with a gradient,
4. fixes the screens that no bubble can rescue,
5. writes the full bubble list (about 115 lines),
6. guards all of it in `npm run flows` and the tests so a later refactor can't break it without anyone noticing.

## Rules everything here follows

- **No feature waits on Uncle.** Every lobby button, the standings badge, every screen and every paper link works from the first lobby of a new career. `state.seen` records what Uncle has said. It never decides what exists.
- **No bubble waits on another bubble.** Each bubble has its own trigger: either the first time a screen opens, or the first time something happens. Bubbles that fire together form a queue, and the next one shows `UNCLE.gap` (0.4 s) after the last one folds. There are no "after N races" delays, no `fireAfter`, and no `taught()`.
- **A bubble closes when the player does what it says**: they tap the thing it points at, steer, fire or sprint. It also closes on a tap on Uncle or the bubble. At sea, it closes after `UNCLE.atSea.linger` (5 s) as well. A bubble closed any of these ways counts as seen.
- **Anything can be heard again.** A long press on any glyph that has a bubble replays that bubble. Settings has a **Reset Uncle** row.
- **Stats are gradients.** No driver behaviour, hire or deal switches on at a fixed stat. A better stat always helps a bit more, and a worse one always helps a bit less.
- **One fact per bubble.** Two lines at most, within the 220 px limit `broken()` already enforces (`src/ui/base/bubble.ts`).

## Before starting

- **Uncommitted work in the main checkout.** Another session has edits in progress in `/Users/dk/Developer/game-portolan` to `src/app/nav.ts`, `src/ui/lobby/lobby.ts`, `negotiation.ts`, `planet.ts`, `port.ts` and the untracked `src/ui/base/play.ts`. Phases 1 and 2 rewrite `lobby.ts` and `nav.ts`. Let that work land on `ui-solid` first, then rebase this branch onto it.
- **`MECHANICS.md`.** It's untracked on `ui-solid`, and a copy is in this worktree. Phase 3 changes figures in §13.8. Commit it in its own commit when the user agrees.
- **Two decisions belong to the user** (marked **Decision** below): whether hiring eligibility becomes a gradient, and whether a sponsor deal can be torn up. Each has a recommended answer that follows the no-gating rule. Neither blocks the other phases.

---

## Phase 1: Remove every UI gate

Every gate today, and what to do with it:

| Gate | Where | Change |
|---|---|---|
| Ship, Sponsors and Opponents buttons only exist once their bubble shows or has been folded | `present()` in `src/career/views/lobby.ts:92` | Delete `present`. `buttons` is always all four, in `ORDER` |
| The bubble chain: team, then ship (once a designer is hired), then sponsors (2 races), then opponents (3 races) | `bubbleOf`, `lobby.ts:35` | Delete. Phase 2 replaces it |
| `LOBBY_BUBBLES` | `src/career/tuning.ts:212` | Delete |
| Standings badge does nothing until the opponents bubble | `standing.opens`, `lobby.ts:110` | Drop the field. The badge always opens Opponents |
| Paper team names only link once `opponents` is seen | `src/career/paper.ts:194` | `links` is always true. Delete `OPPONENTS` |
| Opponents dot hard-coded `false` | `lobby.ts:86` | Dot when a team within 3 places above you built since your last visit, or when your place moved. Add the threshold to `DOTS` |
| Sponsors has nothing to show on race 1 | `offers: []`, `src/career/start.ts:93` | Draw the first offers at career start, with the same draw used after a race |
| Ship screen with no designer is faint | `faint: designer === null`, `src/career/views/ship.ts:164` | Phase 3 seats Uncle as stand-in designer, so the slip is live and shows his face and small figures. Until Phase 3 lands, keep the screen openable and show "no designer" in words |
| `rehearse.ts` and flows send `MarkSeen` to unlock buttons | `dismissed()`, `src/app/rehearse.ts:42` | Delete `dismissed` and its callers. Nothing needs unlocking |

**Guard**
- A test asserts that `lobbyView` is identical except `bubble` for `seen: []` and for `seen` = every id.
- Flows asserts that on a fresh career, every lobby button and the badge opens its screen before race 1.

**Commit:** "Nothing waits on Uncle: every lobby button, the standings badge and the paper's links work from the first lobby, and Sponsors has offers before the first race"

---

## Phase 2: One Uncle for every screen

Today there are two systems. The lobby draws a bubble over the four buttons and nothing else (`drawButtons`, `src/ui/lobby/lobby.ts:281`). The sea has a placer and a chain (`src/ui/sea/uncle.ts`, `src/play/uncle.ts`). Replace both with a single system.

### 2.1 What Uncle can say, as data

New file `src/career/uncle.ts`. It's pure, has no DOM, and its tests run like the other career tests.

```ts
type Where = 'lobby' | 'planet' | 'team' | 'card' | 'negotiation' | 'ship'
  | 'sponsors' | 'opponents' | 'sheet' | 'result' | 'paper' | 'offseason' | 'sea';

type Said = {
  where: Where;
  at: Anchor;                          // the element id or canvas mark it points at
  line: string;
  when: (now: Moment) => boolean;      // its own trigger, never another bubble's seen state
  done?: Deed;                         // the player action that closes it, e.g. 'tap:ship', 'steer'
};

export const SAID: Readonly<Record<BubbleId, Said>>;   // key order = queue order
export const due = (seen: readonly string[], where: Where, now: Moment): BubbleId[];
```

- `Moment` is what a trigger can read: the career state, the screen's view model, and for the sea the `Status & Kit` that `src/play/uncle.ts` already receives.
- `LINES` in `src/ui/base/bubble.ts` moves into `SAID`. `bubble.ts` keeps only the drawing.
- `LobbyView.bubble` is replaced by `due(...)` from each view, so every view model carries `said: BubbleId | null`.

### 2.2 Anchoring and drawing

- Move `placeBubble` and `createUncleAtSea` from `src/ui/sea/uncle.ts` into `src/ui/base/uncle.ts` as `createUncle(host)`.
- `Anchor` is one of:
  - `{ el, side }` for anything in the DOM. This is the existing `Beside`.
  - `{ at: [x, y], side }` for marks drawn on a canvas: the planet's ring and berths, the minimap ring.
  - `{ uncle: true }` for the `hello` bubble, which points at Uncle's own face.
- Every screen hosts one. Screens register anchors by id. A screen with no anchor for a due bubble skips it, and a test checks that every `SAID` entry has an anchor on its screen (see the guard below).
- The lobby's bespoke bubble code in `drawButtons` goes. The lobby uses the shared host like every other screen.

### 2.3 Timing: show fast, never chain

- When a screen opens or its view changes, the host asks `due()` and shows the first id. When that folds, it waits `UNCLE.gap` (0.4 s) and asks again.
- Lobby and screen bubbles fold when:
  - the player taps Uncle or the bubble, or
  - the player does `done`. Tapping the button a bubble points at counts as doing it.
- Sea bubbles fold when:
  - the player does `done`: steer folds on the first stick move past the dead zone, fire on the first shot, gust on the first sprint, heal on the first heal used, or
  - `UNCLE.atSea.linger` (5 s) passes, or
  - the player taps.
  They never need a tap mid-fight.
- In `src/play/uncle.ts`, delete `taught`, `steered`, `FIRST` and `UNCLE_AT_SEA.fireAfter`. `steer` shows once the ship is live, and `fire` once the first rival is in range. Everything else queues on its own trigger.
- `nav.ts` `folding` (`src/app/nav.ts:46,444`) stays as the one path that sends `MarkSeen`, and it now serves every screen. The sea keeps its `seen` callback through `voyage.ts`.

### 2.4 Tap me to close

`hello` is first in `SAID`. It shows in the first lobby, pointing at Uncle's face: *"I'm Uncle. Tap me and I'll shush."* It doesn't block the bubbles queued behind it; it's simply first in line.

### 2.5 Reset Uncle and replay

- **Reset.**
  - Add a career command `ForgetSeen`: it sets `seen` to `[]`. Give it the same phases as `MarkSeen`, and add it to `commands.ts`, `apply.ts`, `lookup.ts` and `fields.ts`.
  - Add a `resetUncle` row to `settingsView` (`src/ui/base/settings.ts`) next to New Career, shown wherever a career is loaded (lobby settings and the sea pause). It uses the same two-step confirm as `newCareer`. The word "Reset Uncle" joins `WORDS`.
  - After a reset, `hello` shows again in the next lobby.
- **Replay.**
  - A long press (the gate already tracks held presses: `src/ui/base/gate.ts:37`) on any glyph with a `SAID` entry on that screen opens that bubble again. It doesn't touch `seen`.
  - At sea, replay only works from the pause screen, because a long press there is a control.
  - That turns the whole list into a glossary you can call up any time.

### Guard

- **Unit tests** for `due()`:
  - no trigger reads `seen` except through `due` itself;
  - for every bubble, its `when` can be made true on some reachable state;
  - every `SAID` entry has an anchor id that its screen registers.
- **Flows:**
  - on a fresh career, `hello` shows in the first lobby, and every P0 bubble shows at least once within its trigger over a scripted first season;
  - after `ForgetSeen`, `hello` shows again;
  - a redraw with nothing new doesn't touch the bubble (the existing redraw check covers this once the host is a region).

**Commits:**
1. Uncle's lines and triggers as data
2. One bubble host for every screen
3. Sea bubbles stop waiting on each other and fold when you act
4. Reset Uncle in settings, and a long press replays any glyph's bubble

---

## Phase 3: Gradients, not thresholds

### 3.1 Driver traits: the arbitrary starting values

Today six behaviours switch fully on at a fixed stat (`TRICKS`, `src/sim/tuning.ts:59`), set by `on = stats[stat] >= needs` in `src/sim/driver.ts:30`. A driver with territory 7 never claims water on purpose, and one with territory 8 does it at full strength.

Each becomes a continuous `Temper` field built with the existing `byStat` (`driver.ts`), which runs linearly over `DRIVER.stat`. The rule for choosing endpoints: **at the top stat the gradient equals today's "on" behaviour exactly, so the best drivers don't change**. Weaker drivers get a share of it that grows with the stat.

| Trick today | Gate | Becomes | Files |
|---|---|---|---|
| `loops`, territory ≥ 8 | `claimUrge` returns 0 (`src/sim/claimer.ts:49`) | Delete the check. `wanting(territory)` (0.33 to 1.75) and `loop` width (60 to 250 m) already scale | `claimer.ts` |
| `lead`, gunnery ≥ 8 | Leads moving targets fully or not at all | `lead: byStat(DRIVER.lead, gunnery)`, a fraction from about 0.1 to 1. Aim at `at + lead × leadVector` | `gunner.ts:160,172` |
| `returnFire`, lookout ≥ 10 | Only answers fire from beyond `RETURN_FIRE.beyond` (90 m) when on | `answer: byStat(DRIVER.answer, lookout)`, a range from 90 m to gun range. The grudge on `shotBy` holds when `d <= answer` | `lookout.ts:42,47` |
| `dodge`, helm ≥ 12 | Sprints away under fire | `dodge: byStat(DRIVER.dodge, helm)`, the gust reserve needed to break away under fire: high helm sprints from any charge, low helm only on a full meter. Deterministic, no new randomness | `purser.ts:155` |
| `outrun`, stormcraft ≥ 10 | Sprints out of the storm | `outrun: byStat(DRIVER.outrun, stormcraft)`, how much storm urgency it takes to sprint. Falls with the stat | `purser.ts:154` |
| `healUnderFire`, nerve ≥ 12 | Heals mid-fight | `bold: byStat(DRIVER.bold, nerve)`, the hull share below which they'll heal under fire, from about 0.15 to today's full trigger | `purser.ts:146` |

- Delete `TRICKS`, `RETURN_FIRE` (it folds into `DRIVER.answer`), `type Trick` and `Temper.tricks` (`src/sim/temper.ts:4,23`).
- **Tests.** `tests/tricks.test.ts` and the `tricks` assertions in `tests/driver.test.ts:83-95` become one property test per field:
  - it never decreases as the stat rises;
  - it's above zero at the lowest stat;
  - at the top stat it equals the old full trick.
  Search for any golden race or replay fixtures (`grep -rn "golden\|fixture\|snapshot" tests`) and regenerate them in their own commit.
- **Balance.** This makes Uncle and weak rivals somewhat better.
  - Before the change, run `tools/sim` career runs on 5 seeds and record: standings spread, Uncle's mean place, sinkings per race, average territory share by territory stat, and storm deaths by stormcraft.
  - After, retune the `DRIVER.*` endpoints until the spread is within 10% of the baseline and every stat still separates drivers in a straight line.
  - Put the before and after figures in the commit message.
- **`MECHANICS.md` §13.8.** Rewrite as gradients, and correct "never claims territory": a weak driver paints and closes loops by accident; only claim mode was gated.

**Commit:** "A driver's stats are gradients: claiming, leading, answering fire, breaking away, outrunning the storm and healing under fire all grow with the stat instead of switching on at it"

### 3.2 Career and player cutoffs

| Cutoff | Where | Becomes | Status |
|---|---|---|---|
| No designer means no development | `developTeam`, `src/career/record/race.ts:60` | Uncle sits in an empty designer seat with stand-in skills (`STAND_IN.designer`, 1 to 2 per line), the same way he already drives. `seatHolder`-style helper `designerSkills(state, team)`; the Ship slip shows his face | Do |
| Gust can't start below 30% | `GUST_METER.least: 0.3`, `src/sim/tuning.ts:23` | Start from any charge above a small floor that stops flicker (0.05). A short sprint costs its own charge | Do |
| Renewal only within 10 races of the end | `CONTRACTS.renewWithin`, `src/career/hiring/talks.ts:34` | Renew any time. The person's score already decides; a long contract left gives them little reason to sign again | Do |
| Only the scout seat gets new candidates after a race | `dealTeam`, `src/career/hiring/deal.ts` | Scout seat gets `DEAL.size` (3), every other role gets 1. A priority, not a lock | Do |
| Better people never appear for a weak team | `eligible`, `src/career/rules/hiring.ts:100`, used in `deal.ts:40` | **Decision.** Recommended: drop `eligible`. Anyone can be in a deal, and `standingScore` already makes a weak team pay much more. A 5★ is nearly unaffordable at 40th, but you can still ask | Ask |
| A signed sponsor slot can't be replaced until the deal ends | `src/career/sponsors.ts` | **Decision.** Recommended: a `TearUp` command that frees the slot for a penalty of `SPONSORS.tearUp` × fee (2 races) | Ask |

**Balance.**
- Stand-in designer: rivals rarely have an empty designer seat, so the effect is mostly on your first season. Check that a no-hire first season still finishes near the bottom.
- Ungated hiring: rerun the career sim and check that the policy's hires don't jump in quality.

**Guard.** One test per row: the gradient never decreases, and the old cliff is gone. For example: designer skill 0 still develops, and a 20% gust starts.

**Commits:** one per row.

---

## Phase 4: Screens no bubble can rescue

A bubble that explains a misleading number just moves the confusion around. Fix these before writing the lines that point at them. Each is one commit.

### Money that isn't money

- **The sponsor "+pays" count.** It's fee × races left, shown with the coin and "+" that mean money in everywhere else, while the balance doesn't move (`pays`, `src/career/views/sponsors.ts:44`; `payout()`, `src/ui/lobby/sponsors.ts:267-305`).
  - Show **+fee / race** instead, with the races-left knots.
  - The coin flies into the sponsor's slot, not toward the balance.
  - Drop `pays`.
- **The debt cliff.** Mark the repossession line (`REPOSSESSION.below`, −10,000) on the money slip whenever the balance is negative. Show the interest figure as "−x / race".

### Ship

- **Focus slip.**
  - Show both rates side by side: focused `0.17 × skill` and unfocused `0.085 × skill`.
  - Mark which one is running.
  - Show design to one decimal (`shown = Math.round`, `src/career/views/ship.ts:68`).
- **Build gain.** Show the real gap. Today `gainOf` (`ship.ts:76`) rounds 0.3 up to +1. Don't offer a build for a gap under 0.5.
- **Line pages.** Next to the 0–100 level, give the value in real terms from `LEVEL_VALUES`: top speed in m/s, turn rate, hull points, reload in seconds, spread.
- **Gun research.** Show "+x / race" next to x/20, and keep "research" visibly separate from the gun line's level.

### Glyphs that mean several things

- **Sinkings** get their own glyph, a sinking hull, replacing the gun glyph in result rows, sponsor objectives and money rows. The gun glyph then only means the Gun line.
- **Storm speed** gets its own glyph, a bolt, on both the lobby slip and the planet screen. Stars then only ever mean "more is better" (person rating, heals).
- **Races left** is shown three ways (flag and number, pips, knots). Use knots and a number everywhere. The flag then only means the race count in the lobby.
- **A place target** on a sponsor objective reads "≤ 19" with a different frame from your own standing's laurel.
- **Points** in the Opponents table get their own mark, not the result screen's starburst.

### Labels

All of these words join `WORDS`.

- The lobby corner slips (coin, laurel, flag) get small words under them.
- The next-race slip gets "Storm" and "Heals".
- The planet screen gets a legend strip: ring, berths, storm, heals.

### Team and cards

- **Ranged stat bars**, which are guesses, are drawn hatched or open, so they read as different from exact bars. Stars show a range too, when the stats are ranges.
- **Mechanic cards** show each stat's effect in race terms: shield +x/s, heal x s, build −x%, upkeep −x%.
- **Driver cards** show one short effect per stat.

### Negotiation

- Once a person is scouted, show what they want: a three-part weight for money, standing and security, plus their preferred seasons.
- A refusal for lack of funds names the reserve: three races of wages (`CONTRACTS.reserveRaces`).

### Opponents and the team sheet

- **The strength bar.** Either widen it to count staff and gun kind alongside part levels, or rename it "Ship". Recommend widening, using `strength()` from `src/career/standin.ts`, which already blends parts and driver.
- **Rows look tappable**: a chevron and a pressed state.

### Result

- Replace "/80" with "of 80".
- The fate stamps (afloat, storm, sunk, forfeit) get one word each.
- Each ledger row gets its word: place prize, sinkings, sea, sponsors, wages, interest.

### Sea HUD

- **Rival ships.** Ships from the top 5 teams in the table carry a small pennant in their team's colour. The minimap shows your teammate.
- **Storm clock.** A distinct holding glyph versus a closing glyph, and a short word when it changes.

**Guard.** Each change adds or updates a view test in `tests/career-*-view.test.ts`. Flows' redraw check covers the new regions.

---

## Phase 5: The bubbles

Columns:
- **Points at** is the anchor.
- **Trigger** is the bubble's own condition, never another bubble.
- **Closes** is the `done` action. Tapping Uncle or the bubble always closes too.
- **P0**: the game can't be learned without it. **P1**: the player will misplay without it. **P2**: polish.

Where several bubbles share a trigger, the table order is the queue order. They show one after another with a 0.4 s gap.

✎ marks a rewrite of an existing line. Lines for screens changed in Phase 4 assume those changes.

### Lobby

| id | Points at | Trigger | Says | Closes | P |
|---|---|---|---|---|---|
| hello | Uncle's face | first lobby | "I'm Uncle. Tap me and I'll shush." | tap | P0 |
| welcome | standing badge | first lobby | "Forty teams. We're fortieth. Up is the only way." | tap badge | P0 |
| team ✎ | Team | first lobby, no designer | "I'm drawing the ship too. Badly. Hire a designer." | tap Team | P0 |
| sail | SAIL | first lobby | "Ready? Sail. I'll take the other ship." | tap SAIL | P0 |
| money | coin slip | first lobby after a race | "Our money. Wages leave after every race." | tap | P0 |
| next | next-race slip | first lobby after a race | "Next planet. Tap it for a look." | tap slip | P1 |
| dot | first button with a dot | first dot | "A dot means something wants doing." | tap that button | P1 |
| race | flag n/10 | race 2's lobby | "Ten races a season. Then winter." | tap | P1 |
| moved | standing arrow | first non-zero move | "The arrow's how far we moved last race." | tap | P2 |
| debt | money slip | balance < 0 | "We're in the red. They charge five percent." | tap | P0 |
| brink | repossession mark | balance < −5,000 | "Under minus ten thousand, they take everything." | tap | P0 |
| winter | winter glyph | first off-season | "Winter. Parts rot, people age. Shop for staff." | tap | P0 |

The lobby's old ship, sponsors and opponents lines move to the first open of their own screens. The buttons are always there, and their dots point the way.

### Planet

| id | Points at | Trigger | Says | Closes | P |
|---|---|---|---|---|---|
| ring | dashed line | first open | "That line's the first storm ring. Start inside it." | tap | P0 |
| berths | your two rings | first open | "That's us. We start side by side." | tap | P1 |
| stormSpeed | Storm row | first open | "More bolts, faster storm. Shorter race." | tap | P0 |
| healStars | Heals row | first open | "More heal stars, more heals floating about." | tap | P1 |

### Team

| id | Points at | Trigger | Says | Closes | P |
|---|---|---|---|---|---|
| seats | the seat row | first open | "Three seats. Driver, designer, mechanic." | tap | P0 |
| uncleSeat | Uncle's card | first open, a seat is Uncle | "That's me filling in. I'm not good. Replace me." | tap | P0 |
| candidates | deal portraits | first open with a deal | "These ones will talk to us. Tap one." | tap a portrait | P0 |
| scouting | spyglass seat | first open | "The spyglass seat gets the most new faces." | move the spyglass | P0 |
| stars | stars on a card | first card | "Stars are overall skill. Half stars count." | tap | P1 |
| guess | a hatched stat bar | first candidate | "Hatched bars are guesses. A report makes them exact." | tap | P1 |
| driverJob | a driver card | first driver | "A driver sails our second ship. Stats are habits." | tap | P1 |
| territory | Territory stat | first driver | "Territory's how keen they are to claim water." | tap | P1 |
| mechanicJob | mechanic seat | first mechanic card | "Mechanic: shield, heals, cheaper builds, less rot." | tap | P1 |
| expiring | contract knots | a contract ≤ 3 races left | "Contract's nearly up. Renew or lose them." | open talks | P0 |
| renew | Renew | first shown | "Renew any time. Longer left, harder sell." | tap | P2 |
| release | Release | first shown | "Letting go costs half their remaining pay." | tap | P2 |

### Candidate and negotiation

| id | Points at | Trigger | Says | Closes | P |
|---|---|---|---|---|---|
| lock | Negotiate | first deal open | "Offer one and the others walk." | tap Negotiate | P0 |
| approach | Approach | first shown | "500 puts anyone top of the next list." | tap | P1 |
| terms | Wage | first negotiation | "Wage, seasons, fee, clause. Push any of them." | change a term | P0 |
| wants | the wants weight | first negotiation | "Some want money, some a good team, some time." | tap | P1 |
| seasons | Seasons | first negotiation | "Everyone has a length they like best." | tap | P1 |
| fee | Fee | first negotiation | "A fee counts half again what wage does." | tap | P2 |
| clause | Clause | first negotiation | "Clause is what a rival pays to steal them." | tap | P1 |
| counter | the counter | first counter | "That's a counter. Take it or try again." | take or offer | P0 |
| tries | attempt marks | first refusal | "Three tries each. Then they stop listening." | tap | P0 |
| reserve | Offer | first refusal for lack of funds | "We must keep three races of wages in the bank." | tap | P0 |

### Ship

The Ship screen is where the game is won, so it gets the most.

| id | Points at | Trigger | Says | Closes | P |
|---|---|---|---|---|---|
| design | design number and bar | first open | "Top number's the design. Best we can build." | tap | P0 |
| fitted | ship rows | first open | "These rows are what each ship has on." | tap | P0 |
| build | Build | first open | "Build brings a ship up to design. All or nothing." | tap Build | P0 |
| focus | Focus slip | first open | "Focus doubles one part's progress. Pick one." | set a focus | P0 |
| gain | the two rates | first open | "Left's with focus, right's without. Per race." | tap | P0 |
| standIn | designer face | first open, no designer | "That's me designing. Slowly. Hire someone." | tap | P0 |
| idle | Focus | after any race with no focus | "No focus throws away the designer's best work." | set a focus | P0 |
| stops | the line stops | first open | "Seven parts. Swipe for the next." | swipe | P0 |
| sails | head | first visit to Sails | "Sails is top speed." | swipe | P0 |
| rigging | head | first visit to Rigging | "Rigging is pickup, and how long you sprint." | swipe | P0 |
| rudder | head | first visit to Rudder | "Rudder is how sharp we turn." | swipe | P0 |
| hull | head | first visit to Hull | "Hull is how much beating we take." | swipe | P0 |
| keel | head | first visit to Keel | "Keel tightens our shots." | swipe | P0 |
| mounts | head | first visit to Mounts | "Mounts reload faster. They don't fire faster." | swipe | P0 |
| gun | head | first visit to Gun | "Gun level is damage. Pick the kind below." | swipe | P0 |
| research | locked gun x/20 | first visit to Gun | "Tap a locked gun to research it instead." | tap a locked gun | P0 |
| researching | the gun being researched | first research set | "Research takes the focus. Other parts still creep." | tap | P1 |
| fit | the fit row | two or more guns unlocked | "Swapping guns costs at least 200." | tap | P1 |
| lateBuild | Build | race 9–10 with a build affordable | "Winter rots fitted parts. Build after, not before." | tap | P1 |
| paint | Paint | first shown | "Paint's 1,000. Pure vanity. I approve." | tap | P2 |

### Sponsors

| id | Points at | Trigger | Says | Closes | P |
|---|---|---|---|---|---|
| slots | empty slot | first open | Tear-up: "Three slots. Tearing a deal up costs two races." No tear-up: "Three slots. Signed deals stay till they run out." | tap | P0 |
| pay | fee per race | first open | "Fee every race. Double if we hit the mark." | tap | P0 |
| obj.place | the ≤ target | first place objective | "A ship finishes this high or better." | tap | P0 |
| obj.sinkings | sinking glyph | first sinkings objective | "Sink this many between us." | tap | P0 |
| obj.sea | territory glyph | first sea objective | "Hold this much water, on average." | tap | P0 |
| obj.afloat | two ships | first afloat objective | "Both ships afloat through the fourth ring." | tap | P0 |
| vanish | offers | first open | "Unsigned offers go after the next race." | sign one | P1 |

### Opponents and the team sheet

| id | Points at | Trigger | Says | Closes | P |
|---|---|---|---|---|---|
| table | first row | first open | "Everyone, by points. Tap a team for a look." | tap a row | P0 |
| points | points | first open | "Top forty places score. Plus two a sinking." | tap | P1 |
| strength | strength bar | first open | "The bar's how strong they are, as best we know." | tap | P1 |
| sheetShips | ship columns | first sheet | "Their parts against ours. Clears up as we race." | tap | P1 |
| report | Report | first sheet | "A report shows true numbers. Till winter." | tap Report | P1 |
| poach | Approach | first sheet | "Approach to poach. We pay their clause." | tap | P1 |
| owner | owner card | first sheet | "Owners sail their own ship. Nerve's their spending." | tap | P2 |

### Result, paper and off-season

| id | Points at | Trigger | Says | Closes | P |
|---|---|---|---|---|---|
| placing | place | first result | "Afloat beats sunk. Then sinkings, then water." | tap | P0 |
| scoring | points | first result | "Top forty score points. Fortieth gets one." | tap | P0 |
| seaMoney | sea row | first non-zero sea money | "Water at each ring close pays us." | tap | P1 |
| wages | wages row | first result | "Wages. Every race, win or lose." | tap | P1 |
| interest | interest row | first interest charged | "Interest. Five percent of what we owe." | tap | P0 |
| met | sponsor row | first objective met | "Mark hit, bonus paid." | tap | P1 |
| missed | sponsor row | first objective missed | "Missed. Fee only." | tap | P1 |
| workshop | paper strip | first strip | "Designer's progress on our focus. Slow, isn't it?" | tap | P1 |
| names | a linked team name | first paper | "Tap a team's name for a look at them." | tap a name | P2 |
| prize | season table | first off-season | "Final table. Prize money by place." | tap | P1 |
| decay | winter bars | first off-season | "Designs lose a fifth. Fitted parts, more." | tap | P0 |
| upkeep | winter bars | first off-season with no mechanic | "No mechanic, so we lost more. Ouch." | tap | P1 |
| ageing | people | first off-season | "Everyone ages. Peaks near thirty, then fades." | tap | P1 |
| shop | Team | first off-season | "Every seat has fresh faces now. Go shopping." | tap Team | P0 |

### Sea

At sea there's one bubble up at a time, and each closes when the player acts, or after 5 s. The old chain (`fire` after steering, everything after both) is gone.

| id | Points at | Trigger | Says | Closes | P |
|---|---|---|---|---|---|
| steer | stick | ship live | "Thumb here. Point where you want to go." | first steer | P0 |
| fire | fire button | first rival in gun range | "Hold to fire. Drag to aim." | first shot | P0 |
| lock | reticle | first gold lock | "Gold sight: locked on. Fire." | first shot | P0 |
| goal | Afloat | 10 s live | "Eighty ships. Outlast them. Sink some on the way." | linger | P0 |
| wingman | wingman chip | 15 s live | "That's me. Same sails. Your shots can't hurt me." | linger | P0 |
| paint | Sea % | 20 s live, no loop closed | "Sail out, loop back. Inside the loop's ours." | first loop closed | P0 |
| home ✎ | Sea % | first loop closed | "Our share. Even a little feeds the shield." | linger | P0 |
| shield | shield bar | first hit taken | "Shield starts empty. It fills while we hold water." | linger | P0 |
| heal | heal slot | first heal picked up | "That's a heal. Tap it when you're hurt." | first heal used | P0 |
| healSlow | heal slot | first heal in progress | "Healing slows us. Pick your moment." | linger | P1 |
| rarity | heal slot | first heal that isn't common | "Brighter heal, bigger fix. Gold's a full refit." | linger | P1 |
| gust ✎ | gust | charge ≥ 0.5 and rival within 150 m | "Tap for a sprint. Spoils your aim, mind." | first sprint | P0 |
| storm | storm clock | first close starts | "Storm's closing. Stay inside the ring." | linger | P0 |
| map | minimap | first close starts | "Map. The inner ring's where the storm's going." | linger | P0 |
| outside | vitals | first storm damage | "Outside the ring the shield won't save us." | back inside | P0 |
| wiped | Sea % | first water lost to the storm | "The storm eats any water outside the ring." | linger | P1 |
| range | reticle | first shot out of range | "Too far. Get closer." | linger | P1 |
| land | reticle | first ball into land | "Land stops shots. Theirs too." | linger | P1 |
| smoke | vitals | hull < 40% | "We're smoking. Heal or run." | heal used | P1 |
| leaders | a pennant ship | first top-5 ship in view | "Pennant's a top-five team. Careful." | linger | P1 |
| ram | vitals | first ram | "Rams hurt both. Faster and bow-first hurts less." | linger | P2 |
| cut | vitals | first scatter hit | "They cut our rigging. Slow for a bit." | linger | P2 |
| final | storm clock | final close | "Last ring. Three minutes, then it's settled." | linger | P1 |
| sunk | Watch / Result | sunk | "Happens to everyone. Mostly me." | tap | P0 |
| watch | Watch / Result | sunk, after `sunk` | "Watch me finish, or skip to the result." | tap either | P2 |

### Lines that changed because of the other phases

- `loops` ("under eight territory, they never claim water") is gone. `territory` replaces it.
- `notch` ("needs a third of a charge") is gone with the gust floor.
- `ship`, `sponsors` and `opponents` leave the lobby. They're replaced by the first-open bubbles on their own screens.
- `idle` applies from race 1, because Uncle stands in as designer.
- `slots` has two versions, one for each answer to the sponsor decision.
- If hiring eligibility stays gated, add `reputation` to the Team table: "Better people want a better team. Climb first." P1.

**Commits:** one per screen table. Each commit includes the anchors that screen registers.

---

## Phase 6: Prove it

- `npm test` passes, including the new tests for `due`, `ForgetSeen`, the gradients and the views.
- `npm run flows` passes with these new checks:
  - every button is reachable on a fresh career;
  - `hello` shows first;
  - every P0 bubble shows within a scripted first season;
  - a reset brings `hello` back;
  - no bubble is a precondition for any tap;
  - the existing redraw and monkey checks still pass.
- The `tools/sim` career comparison (Phase 3) has its before and after figures in the commit messages.
- A manual pass on the iPad, starting a fresh career:
  - first lobby through race 2 and one off-season, using the debug stage to jump ahead;
  - in that session, check that nothing needs a tap on Uncle, that bubbles keep up with taps, and that a long press replays a bubble.

## Order and size

| Phase | Depends on | Size |
|---|---|---|
| 1. Remove UI gates | the main checkout's WIP landed | small |
| 2. Uncle engine, reset, replay | 1 | large |
| 3.1 Driver gradients | nothing (sim only) | medium, mostly tuning |
| 3.2 Career cutoffs | the two decisions, for two rows | medium |
| 4. Display fixes | 1 | large, many small commits |
| 5. Bubble content | 2, plus the Phase 4 change on each screen | large |
| 6. Proof | all | ongoing in each phase |

Phases 3.1 and 4 can run alongside 2. Phase 5 goes screen by screen as each screen's Phase 4 changes land.
