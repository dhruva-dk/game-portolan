# Making the game make sense

Work happens on `ui-solid`. Commit after each step, and rebase, never merge. Don't add code comments.

This plan replaces the earlier "intelligible" plan, which is in git history at 49302f5f. Everything here was agreed in one review session. Items marked **Ask** still need the user.

## The bar for every change

- **No new words on screen outside Uncle's bubbles.** The UI explains itself through glyphs, figures, position and motion, as it does today. If something needs words, Uncle says them.
- **Every UI change must look and feel finished.** Use the house ink, slips, gilt and type. Animate changes the way the screens already do (`answer`, `grow`, `countUp`). A redraw with nothing new changes nothing (the flows redraw check).
- **Reproduce before fixing.** Every bug gets a failing check first, in a test or in `npm run flows`, and the fix makes it pass.
- **No special cases for the first race.** The tutorial is data. No code checks "is this the first race".

## Order

| Step | What | Depends on |
|---|---|---|
| 1 | Bugs | none |
| 2 | Ship and sponsor fixes | none |
| 3 | The gun model | 2 |
| 4 | Career start | none |
| 5 | Uncle's engine, and removing every UI gate | 4 |
| 6 | Uncle's lines, screen by screen | 3, 5 |
| 7 | Backlog (do **not** build without the user's go-ahead) | none |

---

## Step 1: Bugs

Reproduce each one in the browser (`npm run dev` or a flow) before touching code. The iPad bundle was checked and is current, so these aren't a stale build.

### 1.1 The globe drifts off its frame (lobby, top left)

- The globe is a `<canvas>` (`createOrb`, `src/ui/lobby/orb.ts`). It sits beside the next-race slip, whose rings are drawn inside the SVG group `#next` (`nextSlip`, `src/ui/lobby/lobby.ts`).
- **Hypothesis to confirm:** pressing `#next` adds `.tap.down { transform: scale(…) }`. That shrinks the frame and leaves the canvas at its size.
- If it also drifts on resize or as the screen enters, find that cause too.
- **Fix:** the globe and its frame move as one. Either scale the canvas with the press, or put both under the one pressed element.
- **Guard:** a flow that presses and holds `next` and compares the canvas rect with the ring's rect.

### 1.2 Pause does nothing while sunk or watching

- `pauseMatch` returns early unless `phase === 'sailing'` (`src/app/voyage.ts:91`), but the pause button stays on the HUD.
- **Fix:** pause works in every phase except `settling` and `over`.
- After a sinking, the pause menu drops **Forfeit**, because there's nothing to forfeit (`src/ui/sea/pause.ts`).
- **Guard:** a flow at sea that sinks, taps pause, and expects the pause screen without a Forfeit.

### 1.3 The after-sinking bar

- **Now** (`src/ui/sea/after.ts`): a centred 380 px bar, with Watch on the left and Result on the right. Watching swaps Watch for ◀ 🔭 ▶ in Watch's slot, so the bar ends up lopsided.
- **First** confirm the switcher appears and switches ships after Watch. The user reported it missing.
- **Fix:**
  - Bottom centre is for looking: **Watch** before watching, **◀ 🔭 ▶** alone and centred while watching.
  - The bottom-right corner is for moving on: **Result** as a ribbon pointing right, in the same corner as SAIL in the lobby.
  - The old symmetric bar (`ends.ts`, removed in c12a5587) is the reference for the switcher.
- **Guard:** the existing sea flow, plus a check that ◀ and ▶ change the ship shown.

---

## Step 2: Ship and sponsor fixes

### 2.1 Signing a sponsor shows no money

- Drop the count-up `+fee × races left` with a coin (`payout`, `count`, `src/ui/lobby/sponsors.ts`) and the `pays` field (`src/career/views/sponsors.ts`).
- Signing shows only the deal: the card flies in, the seal lands, the knots tie. Money appears on the result screen, when it's paid.

### 2.2 The Focus slip shows the growth that's actually running

- **Now:** `focus.gain` is always the focused figure (`skill × 0.17`), on or off. The unfocused growth (`skill × 0.085`) appears nowhere.
- **After:** off shows the unfocused figure, and on shows the focused one. Toggling animates from one figure to the other so the doubling is visible.
- Figures are to one decimal, with a "/ race" suffix: `+0.9 / race`, and `+1.9 / race` when on.

### 2.3 Design to one decimal

- `shown = Math.round` (`src/career/views/ship.ts`) hides growth of 0.4 to 0.9 a race.
- The design figure and the fitted figures show one decimal everywhere on the Ship screen.

### 2.4 Build shows where it takes the ship, and the bar draws it

- **Now:** `gainOf` shows `+max(1, round(design − fitted))` in green beside the coin, so it reads "+1" for a gap of 0.3.
- **After:** Build reads `◎ cost  → target`, with the target level in ink.
- Each ship bar draws the gap between fitted and design as a **ghost segment** (paler, hatched). On Build, the fill grows into it.
- Pricing doesn't change. It stays gap pricing: `builtUpTo(design) − builtUpTo(fitted)`, the one rule for every part. A per-build yard fee is a possible later tuning if playtesting shows mindless top-ups.

### 2.5 Delete the lobby dots

- Delete `DOT`, `shipDot`, `teamDot`, `sponsorsDot`, `DOTS` (`src/career/tuning.ts`), `buttons[].dot` and their drawing.
- Guiding is Uncle's job from now on.

**Guard:** view tests in `tests/career-views.test.ts` for each changed field, and the flows redraw check over the changed regions.

---

## Step 3: The gun model

### 3.1 The rules

- **All five kinds are available from the start**: Cannon, Scatter, Repeater, Harpoon and Mortar. Each has its own **design level**, starting at `START.level` (5).
- **The designer develops one kind: the pick.**
  - It grows after every race at `gun skill × 0.085`, doubled when the Gun line is focused.
  - **The other four stand still.**
  - The pick defaults to Cannon and can be set even with no designer.
  - With no designer, nothing grows. There's **no stand-in designer**.
- **Winter rots every kind's design** by the usual 20%, like any part.
- **A ship carries one kind at one fitted level**, as today, so the **sim doesn't change**.
  - Build brings the fitted level up to that kind's design.
  - **Fitting a different kind** costs `max(BUILD.leastFit, buildCost(design[kind], SHIPS.leastLevel, thrift))`. That's the price of building it from level 5, the same gap rule.
  - The ship forgets the kind it took off, so swapping back costs again.
  - Any ship can fit any kind at any time.
- **Focus is one line or none.** `{ gun: kind }` focus goes.
- **Rivals** develop and fit their favourite kind (`taste[0]`) for the whole career.

### 3.2 What goes

- `UNLOCK`, `unlockProgress`, `unlocked`, `unlockGain`, `advancedUnlock`, `unlockDone`.
- The `{ gun }` branch of `Focus`, `focusRefusal`'s `locked` and `unlockingOf`.
- `KindView.progress`, `needed`, `unlocking` and `faint`.
- The `'unlocked'` news event and its paper and wording.
- `wantsGun` and `POLICY.gunPerKind`, plus the research branch of `wantedFocus`.
- The research half of the paper's workshop strip. The strip reports the picked kind's growth instead.

### 3.3 State

- The gun line's design becomes one level per kind, plus `pick: GunKind` on `Team`.
- Line-generic code (development, winter, the Ship view's head) reads the Gun line's design through one helper that returns the pick's level, so it doesn't sprout `if line === 'gun'` branches.
- Saves: no one is playing yet. Old saves start a New Career and aren't migrated.

### 3.4 The Gun page: a minimal change to today's screen

No new words. Existing elements change meaning:

| Element | Today | After |
|---|---|---|
| Kinds row glyphs | locked kinds faint, `x/20` under them | all in full ink, each with its **design level** in the figure's place |
| Designer's portrait in the kinds row | only while researching | **always** on the pick. Tapping another glyph moves it, the same gesture as today's research tap |
| Head figure and bar | the gun line's design | the pick's design, so the head means "what's being developed", as on every page |
| A ship's kind strip | unlocked kinds only | all five. The ring means fitted, the gilt mark means selected (`chosen`, `effective()` already do this) |
| A ship bar's tick | the gun line's design | the **selected** kind's design, so the bar previews a gain or a loss |
| The bar on a downgrade | n/a | the stretch of fill between the selected kind's design and the fitted level is **hatched in red**: what the fit would lose. It's the mirror of the ghost segment. Selecting the fitted kind again clears it |
| Build or fit button | `◎ cost +N` | `◎ cost → level`, the level **in red** when it's a downgrade |
| Focus slip | the research focus took it over | doubles the pick, figures as in 2.2 |

The verdict from the throwaway prototype: three new layouts (a shelf of cards, a kinds × ships table, a workshop with tabs) were all rejected as too wordy. The existing layout carries the new model.

### 3.5 Guard

- Career tests:
  - only the pick grows;
  - focus doubles it;
  - winter rots all five;
  - the fit price is the gap from 5 with the 200 floor;
  - swapping back costs again;
  - rivals fit `taste[0]`.
- View tests for the table in 3.4.
- `tools/sim` career runs on 5 seeds before and after, with standings spread and gun kinds in use put in the commit message.
- Update `MECHANICS.md` §2 ("Gun focus (unlocking)"), §4 ("Gun unlocks and fitting") and §12 (rival policy) to the new model in the same step.

---

## Step 4: Career start

- `newCareer` ends with `dealOffers(dealAfterRace(state))`, the same calls `apply.ts` makes after every race. The first lobby then has designer candidates (the spyglass starts on Designer) and three sponsor offers.
- It removes the only lobby without deals or offers. Seed keys don't collide: the first lobby draws with race key 1, the next with race key 2.
- Rivals also get deals before race 1, and their policies may hire. That's accepted as consistent.
- **Guard:** `tests/career-sponsors.test.ts:287` and `:310` flip to expect offers, and a new-career test expects designer candidates.

---

## Step 5: Uncle's engine, and removing every UI gate

### 5.1 Nothing waits on Uncle

- Delete these:
  - `present()` and `bubbleOf` (`src/career/views/lobby.ts`);
  - `LOBBY_BUBBLES` (`src/career/tuning.ts`);
  - `standing.opens`;
  - the paper's `OPPONENTS` link gate (`src/career/paper.ts`);
  - `dismissed()` and its callers (`src/app/rehearse.ts`).
- Every lobby button, the standings badge and the paper's team links work from the first lobby.
- `seen` records what Uncle has said. It never decides what exists.

### 5.2 One table of lines

- Uncle's lines and their triggers move into one pure data table in `src/career/`, which needs no DOM. `LINES` in `src/ui/base/bubble.ts` moves into it, and `bubble.ts` keeps only the drawing.
- Each entry is `{ screen, anchor, line, trigger, if?, closes? }`. The table's order is the chain's order.
- **Triggers:**
  - `open`: the first time its screen opens;
  - an **event**: the first time something happens. Screens find events by comparing the view before and after a change. The sea finds them from the `Status & Kit` that `src/play/uncle.ts` already receives.
  - `if` is an optional condition on the view, for example `lobby.race >= 2` or `balance < 0`. The three-race lessons are just conditions like these.
- **Anchors** are the `data-tap` names controls already carry through `pressable(el, act, name)`. There are two extra kinds: a point on a canvas (the planet's ring and berths, the minimap) and Uncle's own face. A control without a name gets one, which also makes it traceable.
- **Guard:**
  - every entry's anchor exists on its screen;
  - every trigger can come true on some reachable state;
  - no trigger reads `seen` except through the chain itself.

### 5.3 One host, chains, closing

- Every screen hosts the same bubble host. The lobby's own bubble code in `drawButtons` and the sea's chain (`FIRST`, `taught`, `steered`, `UNCLE_AT_SEA.fireAfter`) both go.
- **One bubble on screen at a time.**
  - On screens, a bubble closes on a tap on Uncle or the bubble, or when the player does what it says: a tap on its `closes` name, which the gate reports through one small listener. The next bubble in the chain follows 0.4 s later.
  - At sea, a bubble closes when the player acts, or after 5 s.
- There's no cap on how many a screen shows. Too many beats too few.
- `MarkSeen` stays the only way `seen` grows. It's sent today from `src/ui/lobby/lobby.ts` and `src/app/home.ts`, and both senders move into the host.

### 5.4 Replay and Reset

- **Replay:** tapping Uncle's face with no bubble up replays that screen's lines in order, one per tap. At sea it's done from the pause screen. There's no long press.
- **Reset:**
  - Add a `ForgetSeen` career command (in `commands.ts`, `apply.ts`, `lookup.ts` and `fields.ts`).
  - Add a **Reset Uncle** row in Settings, next to New Career, with the same two-step confirm.

### 5.5 Guard

- Flows:
  - every button and the badge open their screens on a fresh career;
  - Uncle's opening line shows first;
  - every lesson line shows within a scripted first three races;
  - Reset brings the opening line back;
  - no bubble is a precondition for any tap;
  - the redraw and monkey checks still pass.

---

## Step 6: Uncle's lines

How the tables work:

- **At** is the anchor.
- **Trigger** is the line's own condition, never another line.
- **Closes** is the action that closes it. A tap on Uncle or the bubble always closes too.
- **†** means the line depends on a backlog item. Reword it for the current UI, or hold it until that item is approved.
- Wording is a draft. One fact per bubble, two lines at most, within `broken()`'s 220 px.

### The three-race tutorial (lobby lessons)

| id | At | Trigger | Says | Closes |
|---|---|---|---|---|
| opening | Uncle's face | lobby open | "I'm Uncle. I'll show you the ropes for three races." | tap |
| welcome | standing badge | lobby open | "Forty teams. We're fortieth. Up is the only way." | tap badge |
| designer | Team | lobby open, no designer | "Without a designer, nothing on the ship improves. Hire one." | tap Team |
| shipFirst | Ship | lobby open, a designer seated | "Now tell them what to work on." | tap Ship |
| sail | SAIL | lobby open | "Ready? Sail. I'll take the other ship." | tap SAIL |
| sponsorsNow | Sponsors | lobby open, `race >= 2` | "Sponsors pay every race. Sign one." | tap Sponsors |
| buildNow | Ship | lobby open, `race >= 2`, a build affordable | "The design moved on. Build it onto the ship." | tap Ship |
| spyglass | Team | lobby open, `race >= 3` | "Move the spyglass to Mechanic. See who's out there." | tap Team |

### Lobby, always

| id | At | Trigger | Says | Closes |
|---|---|---|---|---|
| money | coin slip | lobby open, `race >= 2` | "Our money. Wages leave after every race." | tap |
| next | next-race slip | lobby open, `race >= 2` | "Next planet. Tap it for a look." | tap slip |
| race | race slip | lobby open, `race >= 2` | "Ten races a season. Then winter." | tap |
| moved | standing arrow | first non-zero move | "The arrow's how far we moved last race." | tap |
| debt | coin slip | `balance < 0` | "We're in the red. They charge five percent." | tap |
| brink | coin slip | `balance < −5,000` | "Under minus ten thousand, they take everything." | tap |
| winter | winter glyph | first off-season | "Winter. Parts rot, people age. Shop for staff." | tap |

### Planet

| id | At | Trigger | Says | Closes |
|---|---|---|---|---|
| ring | dashed line | open | "That line's the first storm ring. Start inside it." | tap |
| berths | your two rings | open | "That's us. We start side by side." | tap |
| stormSpeed | storm row | open | "More marks, faster storm. Shorter race." † | tap |
| healStars | heals row | open | "More heal stars, more heals floating about." | tap |

### Team

| id | At | Trigger | Says | Closes |
|---|---|---|---|---|
| seats | seat row | open | "Three seats. Driver, designer, mechanic." | tap |
| uncleSeat | Uncle's card | open, driver seat empty | "That's me sailing our second ship. Replace me when you can." | tap |
| candidates | deal portraits | open with a deal | "These ones will talk to us. Tap one." | tap a portrait |
| scouting | spyglass seat | open | "The spyglass seat gets new faces after every race." | move the spyglass |
| stars | stars on a card | first card | "Stars are overall skill. Half stars count." | tap |
| guess | a ranged stat bar | first candidate | "Wide bars are guesses. A report makes them exact." | tap |
| driverJob | a driver card | first driver | "A driver sails our second ship. Stats are habits." | tap |
| loops | territory stat | first driver | "Under eight territory, they never try to claim water." | tap |
| mechanicJob | mechanic seat | first mechanic card | "Mechanic: shield, heals, cheaper builds, less rot." | tap |
| reputation | deal portraits | first deal | "Better people want a better team. Climb first." | tap |
| expiring | contract knots | a contract with ≤ 3 races left | "Contract's nearly up. Renew or lose them." | open talks |
| renew | Renew | first shown | "Renewal opens ten races before a contract ends." | tap |
| release | Release | first shown | "Letting go costs half their remaining pay." | tap |

### Candidate and negotiation

| id | At | Trigger | Says | Closes |
|---|---|---|---|---|
| lock | Negotiate | first deal open | "Offer one and the others walk." | tap Negotiate |
| approach | Approach | first shown | "500 puts anyone top of the next list." | tap |
| terms | wage | first negotiation | "Wage, seasons, fee, clause. Push any of them." | change a term |
| seasons | seasons | first negotiation | "Everyone has a length they like best." | tap |
| fee | fee | first negotiation | "A fee counts half again what wage does." | tap |
| clause | clause | first negotiation | "Clause is what a rival pays to steal them." | tap |
| counter | the counter | first counter | "That's a counter. Take it or try again." | take or offer |
| tries | attempt marks | first refusal | "Three tries each. Then they stop listening." | tap |
| reserve | Offer | first refusal for lack of funds | "We must keep three races of wages in the bank." | tap |

### Ship

| id | At | Trigger | Says | Closes |
|---|---|---|---|---|
| design | head figure | open | "Top number's the design. Best we can build." | tap |
| fitted | ship rows | open | "These rows are what each ship has on." | tap |
| ghost | a ghost segment | open, a gap exists | "The pale bit's what a build adds." | tap |
| build | Build | open | "Build brings a ship up to the design. All of it." | tap Build |
| focus | Focus slip | open | "Focus doubles one part's growth. Pick one." | set a focus |
| gain | the figure in the Focus slip | open | "That's what the designer adds each race." | tap |
| noDesigner | Focus slip | open, no designer | "No designer, no progress. Hire one." | tap |
| idle | Focus | open after a race with no focus, a designer seated | "No focus wastes the designer's best work." | set a focus |
| stops | the stop row | open | "Seven parts. Swipe for the next." | swipe |
| sails | head | first visit to Sails | "Sails is top speed." | swipe |
| rigging | head | first visit to Rigging | "Rigging is pickup, and how long you sprint." | swipe |
| rudder | head | first visit to Rudder | "Rudder is how sharp we turn." | swipe |
| hull | head | first visit to Hull | "Hull is how much beating we take." | swipe |
| keel | head | first visit to Keel | "Keel tightens our shots." | swipe |
| mounts | head | first visit to Mounts | "Mounts reload faster. They don't fire faster." | swipe |
| gun | head | first visit to Gun | "Gun level is damage, for whichever gun it is." | swipe |
| kinds | kinds row | first visit to Gun | "Five guns, each with its own level." | tap |
| pick | the designer on the pick | first visit to Gun | "Tap a gun and I'll put the designer on it." | move the pick |
| still | an unpicked kind | first visit to Gun | "The others stand still till we pick them." | tap |
| fit | a ship's kind strip | first visit to Gun | "Tap a gun here to fit it to this ship." | tap a kind |
| refit | Build showing a fit | first fit selected | "A new gun is built from scratch. Swapping back costs again." | tap |
| downgrade | a red level on Build | first downgrade selected | "Red means weaker than what we've got." | tap |
| cannon | Cannon glyph | first Cannon selected or picked | "Cannon. Good at everything, best at nothing." | tap |
| scatter | Scatter glyph | first Scatter selected or picked | "Scatter. Close range. Cuts their rigging." | tap |
| repeater | Repeater glyph | first Repeater selected or picked | "Repeater. Small shots, lots of them." | tap |
| harpoon | Harpoon glyph | first Harpoon selected or picked | "Harpoon. One big hit, from far. Slow to wind up." | tap |
| mortar | Mortar glyph | first Mortar selected or picked | "Mortar. Lobs over land. Useless up close." | tap |
| lateBuild | Build | race 9–10, a build affordable | "Parts rot in winter. Build after, not before." | tap |
| paint | Paint | first shown | "Paint's 1,000. Pure vanity. I approve." | tap |

### Sponsors

| id | At | Trigger | Says | Closes |
|---|---|---|---|---|
| slots | an empty slot | open | "Three slots. Signed deals stay till they run out." | tap |
| pay | fee | open | "Fee every race. Bonus on top if we hit the mark." | tap |
| obj.place | the place target | first place objective | "A ship finishes this high or better." | tap |
| obj.sinkings | sinkings objective | first sinkings objective | "Sink this many between us." | tap |
| obj.sea | sea objective | first sea objective | "Hold this much water, on average." | tap |
| obj.afloat | afloat objective | first afloat objective | "Both ships afloat through the fourth ring." | tap |
| vanish | offers | open | "Unsigned offers go after the next race." | sign one |

### Opponents and the team sheet

| id | At | Trigger | Says | Closes |
|---|---|---|---|---|
| table | first row | open | "Everyone, by points. Tap a team for a look." | tap a row |
| points | points | open | "Top forty places score. Plus two a sinking." | tap |
| strength | strength bar | open | "The bar's their ship, as best we know." | tap |
| sheetShips | ship columns | first sheet | "Their parts against ours. Clears up as we race." | tap |
| report | Report | first sheet | "A report shows true numbers. Till winter." | tap Report |
| poach | Approach | first sheet | "Approach to poach. We pay their clause." | tap |
| owner | owner card | first sheet | "Owners sail their own ship. Nerve's their spending." | tap |

### Result, paper and off-season

| id | At | Trigger | Says | Closes |
|---|---|---|---|---|
| placing | place | first result | "Afloat beats sunk. Then sinkings, then water." | tap |
| scoring | points | first result | "Top forty score points. Fortieth gets one." | tap |
| prize | place prize row | first result | "Prize money, by where we finished." | tap |
| seaMoney | sea row | first non-zero sea money | "Water held at each ring close pays us." | tap |
| sponsorRow | sponsor row | first sponsor paid | "Sponsor fees, paid now." | tap |
| wages | wages row | first result | "Wages. Every race, win or lose." | tap |
| interest | interest row | first interest charged | "Interest. Five percent of what we owe." | tap |
| met | sponsor row | first objective met | "Mark hit, bonus paid." | tap |
| missed | sponsor row | first objective missed | "Missed. Fee only." | tap |
| workshop | paper strip | first strip | "Designer's progress on our focus. Slow, isn't it?" | tap |
| names | a linked team name | first paper | "Tap a team's name for a look at them." | tap a name |
| seasonTable | season table | first off-season | "Final table. Prize money by place." | tap |
| decay | winter bars | first off-season | "Designs lose a fifth. Fitted parts, more." | tap |
| upkeep | winter bars | first off-season, no mechanic | "No mechanic, so we lost more. Ouch." | tap |
| ageing | people | first off-season | "Everyone ages. Peaks near thirty, then fades." | tap |
| shop | Team | first off-season | "Every seat has fresh faces now. Go shopping." | tap Team |

### Sea

One bubble at a time. Each closes when the player acts, or after 5 s. Heal and gust are **proactive**: they don't wait for the player to stumble on them.

| id | At | Trigger | Says | Closes |
|---|---|---|---|---|
| steer | stick | ship live | "Thumb here. Point where you want to go." | first steer |
| fire | fire button | first rival in gun range | "Hold to fire. Drag to aim." | first shot |
| lock | reticle | first gold lock | "Gold sight: locked on. Fire." | first shot |
| goal | afloat count | 10 s live | "Eighty ships. Outlast them. Sink some on the way." | linger |
| wingman | wingman chip | 15 s live | "That's me. Same sails. Your shots can't hurt me." | linger |
| paint | sea % | 20 s live, no loop closed | "Sail out, loop back. Inside the loop's ours." | first loop closed |
| home | sea % | first loop closed | "Our share. Even a little feeds the shield." | linger |
| healSeen | the nearest heal | first heal on screen | "Glowing crate. Sail over it, it patches us up." | first pickup |
| heal | heal slot | first heal picked up | "Tap it when you're hurt." | first heal used |
| gust | gust | 25 s live, charge ≥ 0.3 | "Tap for a sprint. Spoils your aim, mind." | first sprint |
| notch | gust | first refused sprint | "Needs a third of a charge to go." | linger |
| shield | shield bar | first hit taken | "Shield starts empty. It fills while we hold water." | linger |
| healSlow | heal slot | first heal in progress | "Healing slows us. Pick your moment." | linger |
| rarity | heal slot | first heal that isn't common | "Brighter heal, bigger fix. Gold's a full refit." | linger |
| storm | storm clock | first close starts | "Storm's closing. Stay inside the ring." | linger |
| map | minimap | first close starts | "Map. The inner ring's where the storm's going." | linger |
| outside | vitals | first storm damage | "Outside the ring the shield won't save us." | back inside |
| wiped | sea % | first water lost to the storm | "The storm eats any water outside the ring." | linger |
| range | reticle | first shot out of range | "Too far. Get closer." | linger |
| land | reticle | first ball into land | "Land stops shots. Theirs too." | linger |
| smoke | vitals | hull < 40% | "We're smoking. Heal or run." | heal used |
| leaders | a pennant ship | first top-5 ship in view | "Pennant's a top-five team. Careful." † | linger |
| ram | vitals | first ram | "Rams hurt both. Faster and bow-first hurts less." | linger |
| cut | vitals | first scatter hit | "They cut our rigging. Slow for a bit." | linger |
| final | storm clock | final close | "Last ring. Three minutes, then it's settled." | linger |
| sunk | Watch | sunk | "Happens to everyone. Mostly me." | tap |
| watch | Watch | sunk | "Watch the rest, or skip to the result." | tap either |
| switch | ◀ 🔭 ▶ | watching starts | "Arrows switch ships." | tap an arrow |

**Commits:** one per screen table, each with the `data-tap` names and anchors that screen needs.

---

## Step 7: Backlog

**DO NOT BUILD ANY OF THESE UNLESS THE USER SPECIFIES THAT ITEM.** They come from the earlier plan's display review and were not discussed here.

- A sinkings glyph (a sinking hull) separate from the gun glyph, in result rows, sponsor objectives and money rows.
- A storm-speed glyph (a bolt) instead of stars, on the lobby slip and the planet screen.
- One way of showing races left (knots and a number) instead of three.
- A sponsor place target read as "≤ 19", framed differently from your own standing's laurel.
- Points in the Opponents table with their own mark, not the result screen's starburst.
- Small words under the lobby's corner slips, "Storm" and "Heals" on the next-race slip, and a legend strip on the planet screen. Note that this runs against the no-new-words rule.
- Ranged (guessed) stat bars drawn hatched or open. Stars showing a range.
- Mechanic and driver cards showing each stat's effect in race terms.
- Negotiation showing what a scouted person wants (money, standing, security, seasons). A refusal for lack of funds naming the reserve.
- An Opponents strength bar that counts staff and gun kind (`strength()` in `src/career/standin.ts`). Rows that look tappable.
- Result: "of 80" instead of "/80", one word per fate stamp, a word per ledger row.
- A debt slip marking the repossession line, and interest as "−x / race".
- Line pages giving real values (m/s, turn rate, hull points, reload s, spread) from `LEVEL_VALUES`.
- Sea: a pennant on top-5 teams' ships, your teammate on the minimap, distinct storm-clock glyphs for holding and closing.

---

## Out of scope

Each of these was discussed and deliberately left out. Future work at most.

- AI driver stat gradients (`TRICKS` becoming continuous) and the balance retune they need.
- Career cutoffs: renewal any time, candidates in every seat after a race, ungated hiring (`eligible`), tearing up sponsor deals, a gust floor below 30%.
- A stand-in designer.
- An FPS counter in the UI.
- Next winter's rot marked on the Ship screen. Uncle says parts rot instead.
- Charging builds full price from level 0. Gap pricing stays.
- A queue cap per screen. Chains show one at a time, with no cap.

## Proof

- `npm test` passes, with the new career, view and table tests.
- `npm run flows` passes, with the new checks from steps 1 and 5.
- `tools/sim` before and after figures for step 3 are in its commit message.
- A manual pass on the iPad from a fresh career through race 3 and one off-season, using the debug stage to jump ahead:
  - nothing needs a tap on Uncle to unlock;
  - chains keep up with taps;
  - Uncle's face replays a screen's lines;
  - Reset Uncle restarts the tutorial.
