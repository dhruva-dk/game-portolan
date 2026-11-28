# Portolan mechanics

This explains how each game system works and what it does. The figures come from
the tuning files: `src/career/tuning.ts` for the career and `src/sim/tuning.ts`
for the race. If a tuning value changes, these figures change too, so treat the
code as the authority.

The game runs in two layers:

- **The career** (`src/career`): the lobby between races. It holds money, staff,
  ship design, sponsors and the league table. It changes only through
  **commands** (`src/career/commands.ts`), each of which is either applied or
  refused with a reason (`src/career/apply.ts`).
- **The race** (`src/sim`): a five-minute, 80-ship battle royale on a seeded
  planet. The career turns into a `MatchSetup` (`src/career/fit.ts`) that the
  race reads. The race hands back a `MatchResult`, and the career scores it.

Contents

1. [The season loop](#1-the-season-loop)
2. [The focus system (design development)](#2-the-focus-system-design-development)
3. [Design, building and the ship's parts](#3-design-building-and-the-ships-parts)
4. [Gun unlocks and fitting](#4-gun-unlocks-and-fitting)
5. [Staff: drivers, designers, mechanics](#5-staff-drivers-designers-mechanics)
6. [Hiring and contracts](#6-hiring-and-contracts)
7. [Scouting and knowledge](#7-scouting-and-knowledge)
8. [Points, standings and reputation](#8-points-standings-and-reputation)
9. [Money](#9-money)
10. [Sponsors](#10-sponsors)
11. [The off-season](#11-the-off-season)
12. [Rival teams (the policy)](#12-rival-teams-the-policy)
13. [The race](#13-the-race)

---

## 1. The season loop

|             |                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| League      | 40 teams × 2 ships = 80 ships per race (`LEAGUE`)                                                                               |
| Season      | 10 races, then an off-season; seasons never end                                                                                 |
| Your team   | Team index 0 (`YOURS`). You sail ship 0. Ship 1 is sailed by your hired driver, or by **Uncle** when the driver's seat is empty |
| Rival teams | The owner sails ship 0 using the owner's own driver stats. The hired driver sails ship 1                                        |

The career is always in one of three phases (`Phase` in `src/career/state.ts`):
`lobby`, then `racing`, then back to `lobby`. After race 10 it goes to `offseason`
instead.

**StartRace** (lobby → racing). Every rival team runs its policy first, then the
race starts (`startRace`, `src/career/apply.ts`).

**RecordRace** (racing → lobby/offseason). This runs a fixed pipeline
(`recordRace`, `src/career/apply.ts`):

1. Score the race: points, best place and last standing (`scoreRace`).
2. Work out every team's money and pay it (`raceMoney`, `payRace`).
3. Repossess any team whose balance is below −10,000.
4. **Develop**: designers raise design levels and unlock progress. This is the step where focus applies.
5. Count down contracts and sponsor deals by one race.
6. Narrow your knowledge of rival ships.
7. Write news events and the race report.
8. If it was race 10, enter the off-season. Otherwise go to the next race's lobby, deal new hiring candidates and draw new sponsor offers.

**FinishOffseason** (offseason → lobby). Rivals run their policy, expired
contracts are released, and the season turns over.

Most career commands work in both the `lobby` and `offseason` phases
(`VALID_IN`). These are: SetFocus, Build, FitGun, Repaint, SetScoutSeat,
BuyReport, Approach, Offer, AcceptCounter, Release and SignSponsor.

---

## 2. The focus system (design development)

**What it is.** Focus tells your **designer** what to work on between races. A
team has exactly one focus at a time (`Focus` in `src/career/state.ts:21`). It
takes one of three values:

| Focus         | Meaning                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------- |
| `{ line: L }` | Develop part line `L` (sails, rigging, rudder, hull, keel, mounts or gun) at **double** speed |
| `{ gun: K }`  | Research gun kind `K` to unlock it                                                            |
| `null`        | No focus. Every line still develops at the base rate                                          |

### When it runs

Focus does nothing at the moment you set it. It applies once **after every
race**, in the `develop` step of `RecordRace` (`src/career/record/race.ts`,
`developTeam`). It also applies only when the team **has a designer**. Without a
designer nothing develops, whatever the focus is.

### Line development

Each of the seven lines develops separately. The designer has one stat (1–20)
per line, named after the line. After each race:

```
design[line] += rate × designerSkill[line]      (capped at 100)

rate = 0.085   unfocused   (unfocusedRate, src/career/rules/development.ts:14)
rate = 0.170   focused     (focusedRate = ECONOMY.focus × unfocused, ECONOMY.focus = 2)
```

So **every line always improves**, and focusing a line doubles that line's gain.
Focus never takes anything away from the other lines.

| Designer skill in the line | Unfocused, per race | Focused, per race | Focused, per season |
| -------------------------- | ------------------- | ----------------- | ------------------- |
| 5                          | +0.43               | +0.85             | +8.5                |
| 10                         | +0.85               | +1.70             | +17                 |
| 15                         | +1.28               | +2.55             | +25.5               |
| 20                         | +1.70               | +3.40             | +34                 |

**Why the base rate is 0.085.** It is derived as `winter × (parLevel(1) −
parLevel(0)) / (racesPerSeason × 20)`, which is 0.2 × 85 / 200. At that rate, a
top designer's _unfocused_ gain over a season (17 levels) exactly cancels the
off-season decay at the top par level of 90 (see [§11](#11-the-off-season)).
Unfocused development therefore only holds a team in place. **Focus is how a
team climbs a line.**

### Gun focus (unlocking)

With `{ gun: K }`, all seven lines still develop at the unfocused rate, and
research on gun `K` also advances:

```
unlockProgress[K] += designerGunSkill / 4      (UNLOCK.perSkill = 4)
unlocked when progress ≥ 20                     (UNLOCK.needed = 20)
```

That works out to `ceil(80 / gunSkill)` races. A gun skill of 20 takes 4 races,
10 takes 8 races, and 4 takes 20 races (two seasons). When the unlock completes:

- the gun joins `unlocked`, which is kept in the team's taste order,
- **focus resets to `null` automatically** (`focus: done ? null : focus`),
- an `unlocked` news item runs in the paper.

Progress on each gun is saved separately (`unlockProgress` is per kind). If you
switch focus away from a gun and come back later, the progress is still there.

### The trade-off

Because the base rate always applies, the only real choice is **which line gets
the second 0.085 × skill, or whether to spend it on a gun**. A gun focus gives up
that bonus on one line. A `null` focus gives up the bonus and buys nothing, so it
is never the best choice. The lobby therefore marks the Ship tab with a dot
whenever you have a designer and no focus (`shipDot`,
`src/career/views/lobby.ts:63`).

The best line to focus is usually the line where your designer is strongest
(gain scales with skill) or the line that matters most for how you race. The
second table in [§3](#3-design-building-and-the-ships-parts) shows what each
level is worth in the race.

### Design is not the ship

Focus raises the team's **design** level, which is the best part the team _can_
build. Ships keep racing on their **fitted** levels until you pay to **Build**
([§3](#3-design-building-and-the-ships-parts)). The race reads only fitted
levels. Development is free. Turning it into speed or hull costs money.

### Setting focus (rules and UI)

- Command: `{ type: 'SetFocus', team, focus }`, valid in the lobby and the off-season.
- Refusals (`focusRefusal`, `src/career/development.ts:97`):
  - `same`: that focus is already set.
  - `locked`: you tried to research a gun that is **already unlocked**.
- On the **Ship** screen (`src/ui/lobby/ship.ts`), each line page has a **Focus**
  slip. It shows your designer's portrait and the focused gain per race,
  `+designGain(skill, focusedRate)`. Tap it to focus that line. Tap it again to
  clear the focus. The slip is faded and refuses taps when you have no designer.
- On the **Gun** page, each locked gun kind shows progress `x / 20`. Tap one to
  research it. Tap the one being researched to stop.
- Focus lasts across races and across the off-season until you change it or an
  unlock completes.

### Feedback

The race report records a **workshop** entry for your team when you had a focus
and a designer (`workshop`, `src/career/record/report.ts:37`). The entry is the
focused line's design level before and after the race (out of 100), or the gun's
unlock progress before and after (out of 20). The newspaper shows it as a strip
(`src/career/views/paper.ts`).

### How rivals choose focus

`wantedFocus` (`src/career/policy/policy.ts:22`):

1. If no designer is seated, the focus is `null`.
2. If some gun in the team's taste is still locked **and** `design.gun ≥ 25 ×
(guns unlocked)`, research the first locked gun in taste order. Teams unlock
   more guns as their gun line grows.
3. Otherwise focus the line with the highest `skill × weight`. The weight is 1.5
   when that line is below the team's average design level and 1 otherwise. Rivals
   prefer their designer's strengths but pull weak lines back up.

---

## 3. Design, building and the ship's parts

Each team has a **design** level from 0 to 100 for each of seven lines. Each of
its two ships has a **fitted** level per line plus a fitted gun kind
(`Ship = { fitted, gun }`). New teams start every line at 5 (`START.level`).
`SHIPS.leastLevel = 5` is the floor that the off-season decay works toward.

### What each line does in the race

`shipValues` (`src/career/fit.ts`) maps fitted levels linearly from 0 to 100
using `LEVEL_VALUES`:

| Line    | Race value                                     | At 0 | At 100 | Per 10 levels |
| ------- | ---------------------------------------------- | ---- | ------ | ------------- |
| sails   | `topSpeed`                                     | 20   | 45     | +2.5          |
| rigging | `gather` (how fast gust charge builds)         | 0.9  | 2.0    | +0.11         |
| rigging | `gustCapacity` (gust charges held)             | 3    | 8      | +0.5          |
| rudder  | `turnRate`                                     | 0.45 | 0.8    | +0.035        |
| hull    | `hullPoints`                                   | 80   | 200    | +12           |
| keel    | `spreadFactor` (shot spread; lower is tighter) | 1.3  | 0.6    | −0.07         |
| mounts  | `reloadFactor` (reload time; lower is faster)  | 1.2  | 0.6    | −0.06         |
| gun     | `damageFactor`                                 | 0.6  | 4.6    | +0.4          |
| gun     | `assistCone` (aim-assist width)                | 0.06 | 0.1    | +0.004        |

[§13](#13-the-race) explains how the race uses each of these values.

### Building

**Build** `{ slot, line }` raises one ship's fitted level in one line **all the
way up to the current design level**. You cannot build part of the way. The
price is the difference in a convex cost curve (`buildCost`,
`src/career/rules/development.ts`):

```
B(level) = 1000·level + 15000·85·merit(level)³ / 3      where merit = (level − 5)/85
price    = ceil(0.01 · (B(design) − B(fitted)) · (1 − 0.02 · thrift))
```

`thrift` is the mechanic's stat. A thrift of 20 cuts every build by 40%.

| Upgrade  | Price (no mechanic) | With thrift 20 |
| -------- | ------------------- | -------------- |
| 5 → 20   | 174                 | 105            |
| 20 → 40  | 474                 | 285            |
| 40 → 60  | 1,055               | 633            |
| 60 → 80  | 1,969               | 1,181          |
| 90 → 100 | 1,784               | 1,071          |

Refusals: `same` if the ship is already at the design level, and `funds` if you
cannot pay. The lobby dot also lights when some line is 8 or more levels behind
design and you can afford to build it (`DOTS.buildGap`).

---

## 4. Gun unlocks and fitting

Gun kinds (`src/sim/kinds.ts`): **cannon, scatter, repeater, harpoon, mortar**.
[§13](#13-the-race) describes how each one behaves in the race.

- Every new team, yours included, starts with **cannon only**. Rival teams start
  with up to 4 extra guns, more for higher standings (`unlockCount`).
- Each team has a **taste**: a seeded order of all five kinds. It sets the order
  rivals research and fit guns in, and the order your unlocked list is shown in.
- Unlock a gun through gun focus ([§2](#gun-focus-unlocking)).
- **FitGun** `{ slot, kind }` swaps a ship's gun to an unlocked kind and **also
  brings that ship's gun level up to the gun design level**. The price is
  `max(200, buildCost(design.gun, fitted.gun))`, so a swap costs at least 200.
  Refusals: `locked` (kind not unlocked), `same` (already fitted), `funds`.

---

## 5. Staff: drivers, designers, mechanics

A team has three seats: **driver**, **designer** and **mechanic**. Every person
has stats from 1 to 20.

| Role     | Stats                                                | What they do                                                                                                                                                                             |
| -------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Driver   | gunnery, helm, nerve, territory, stormcraft, lookout | Sails ship 1 as a bot. Each stat drives one part of the bot's AI ([§13](#13-the-race)). With no driver, **Uncle** sails using stand-in stats (gunnery 2, territory 2, everything else 1) |
| Designer | sails, rigging, rudder, hull, keel, mounts, gun      | Develops design after each race ([§2](#2-the-focus-system-design-development)). With no designer, nothing develops                                                                       |
| Mechanic | shield, healSpeed, healAmount, thrift, upkeep        | Race values for **both** ships, plus build discounts and winter upkeep                                                                                                                   |

Mechanic values (`MECHANIC_VALUES`; "none" means the seat is empty):

| Value                                          | Formula                   | None | Stat 10 | Stat 20 |
| ---------------------------------------------- | ------------------------- | ---- | ------- | ------- |
| `shieldRate` (shield regen per second)         | 2 + 0.2·shield            | 1.5  | 4.0     | 6.0     |
| `healTime` (seconds to apply a heal)           | 2.2 − 0.07·healSpeed      | 2.5  | 1.5     | 0.8     |
| `healFactor` (multiplies hull a heal restores) | 0.9 + 0.03·healAmount     | 0.8  | 1.2     | 1.5     |
| build discount                                 | 2% per thrift point       | 0%   | 20%     | 40%     |
| winter loss on fitted parts                    | 20% + 20%·(1 − upkeep/20) | 40%  | 30%     | 20%     |

**Stars.** A person's rating is `floor(mean stat / 4 × 2) / 2`, which gives 0 to 5
stars in half steps (`stars`, `src/career/rules/person.ts`).

**Ageing** (`form`, `src/career/rules/person.ts`). Each person has fixed _peak_
stats, a peak age between 26 and 31 and a retirement age between 36 and 42. Their
current stats are the peak stats × form, where form is:

- before the peak age: −5% per year short of it (floor 50%),
- from the peak age to peak age + 3: 100%,
- after that: −4% per year (floor 30%).

Everyone ages one year each off-season. People who reach retirement age leave and
are replaced by rookies aged 18–21 with levels 2–20. Peak stats are drawn around
an overall level with a random "spikiness", so some people are all-rounders and
others are specialists.

The league starts with 60 free agents per role. Rival staff start at levels that
scale with team standing.

---

## 6. Hiring and contracts

### Candidates (deals)

You cannot sign just anyone. After each race, each role gets a **deal** of
candidates (`src/career/hiring/deal.ts`):

- **Scout seat.** One role is your scout seat (**SetScoutSeat**). After each race
  only that role gets a full deal of **3 candidates**, drawn from free agents
  who are _eligible_ for your reputation. In the off-season every role gets a
  full deal.
- **Approach** (500). Pay to put one specific person, even someone under
  contract with another team, at the top of the next deal for that role.
- **Lock.** Your first offer to a new candidate **locks** the deal to that
  person. You cannot then make offers to the other candidates in the same deal.
- **Eligibility.** A person expects a team standing of `40 − 39 × stars / 5`.
  Their standing score is `clamp(1 − (reputation − expected)/20, 0, 1.2)`, and
  they consider you only when that score is at least 0.5. A 5★ person expects a
  standing of about 1, so they only consider teams with a reputation of about 11
  or better.

### Wages and offers

The asking wage per race is `0.5 × income(stars/5) / 3 × wageFactor`, rounded to 10. `wageFactor` is personal and ranges from 0.7 to 1.3.

| Stars      | 0   | 1   | 2   | 3     | 4     | 5     |
| ---------- | --- | --- | --- | ----- | ----- | ----- |
| Ask / race | 170 | 270 | 570 | 1,070 | 1,770 | 2,670 |

An **Offer** sets the terms `{ wage, seasons 1–3, signing fee, buyout clause }`.
The person scores it (`offerScore`, `src/career/rules/hiring.ts`) against their
private wants, which are money, standing and security and add up to 1:

```
score = money·(wage + 1.5·fee/(seasons·10))/ask
      + standing·standingScore
      + security·(1 − |seasons − preferred|/2)
      − 0.1·max(0, clause/standardClause − 1)        standardClause ≈ 10 races of wage
```

- A score of **1 or more** signs.
- **0.85 or more** gets a **counter-offer** at the lowest wage that reaches 1.05. **AcceptCounter** takes it.
- Anything lower is refused. You have **3 attempts** per person.

### Costs and constraints

- **Cost to sign** = fee + the buyout clause owed to their current team + the
  release cost of whoever currently holds your seat.
- **Reserve rule.** A signing is refused (`funds`) unless your balance afterwards
  still covers **3 races** of the new wage bill.
- **Release** costs 0.5 × wage × races left on the contract.
- **Length.** A signing in the off-season runs `seasons × 10` races. A signing
  mid-season runs the rest of this season plus `(seasons − 1) × 10` races.
- **Renewal.** You can offer your own person a renewal within 10 races of their
  contract ending. Renewals add whole seasons.
- **Expiry.** Contracts that reach 0 are released when the off-season ends.
- **Poaching.** If another team signs your person, they pay you that person's buyout clause.

---

## 7. Scouting and knowledge

Not everything is visible (`src/career/knowledge`):

- **People.** You see each stat of someone not on your team as a range about 6
  wide around the true value, with a seeded offset. You see exact stats for your
  own staff and for anyone you have bought a **report** on (**BuyReport**,
  200 × top known stars, minimum 100). Reports are discarded each off-season.
- **Rival ships.** You see each rival ship's fitted levels as ranges 30 wide.
  After every race, each range narrows toward the true value by a random share
  of up to 25% on each side. When a rival builds a line, that range is redrawn
  20 wide. All ranges are redrawn each off-season.

---

## 8. Points, standings and reputation

**Points per ship** (`placePoints`, `src/career/rules/standing.ts`):

| Place  | 1   | 2   | 3   | 4–40                             | 41–80 |
| ------ | --- | --- | --- | -------------------------------- | ----- |
| Points | 50  | 44  | 40  | 41 − place (4th = 37 … 40th = 1) | 0     |

Each sinking is worth **+2 points**. A team scores both of its ships.

**Standings** sort teams by points, then by best single-ship place this season,
then by last season's standing.

**Reputation** is how the world rates you during a season. It starts at last
season's final standing and moves linearly toward your current standing as races
are run:

```
reputation = previousStanding + (standing − previousStanding) × racesDone / 10
```

Reputation drives sponsor fees and targets, and which hiring candidates will
consider you. You start the first season with a previous standing of 40, which
is last.

---

## 9. Money

Income is built from a curve over merit (0 = worst, 1 = best):
`income(m) = 1000 + 15000·m²`, which runs from 1,000 to 16,000.

**After each race** (`teamMoney`, `src/career/record/pay.ts`):

| Row                   | Amount                                                                                                                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Place prize, per ship | 0.4 × income(place merit) / 2: 1st 3,200 · 10th 2,555 · 20th 1,930 · 40th 969 · 80th 200                                                                                                      |
| Sinkings              | 154 per sinking                                                                                                                                                                               |
| Sea                   | ≈ 12,128 × your team's average share of the water inside the storm. The share is sampled at each of the 7 circle closings ([§13.6](#136-territory-the-sea)). A 10% share is worth about 1,213 |
| Sponsors              | Each deal's fee, plus its bonus if the objective was met ([§10](#10-sponsors))                                                                                                                |
| Wages                 | Minus the wage bill of every employee                                                                                                                                                         |
| Interest              | Minus 5% of any negative balance, charged after the rows above                                                                                                                                |

**Repossession.** A team whose balance ends a race **below −10,000** is
repossessed. Its yard resets to the start: every level back to 5, cannon only,
all seats empty, and the staff released. Its balance becomes 1,500. This applies
to you too.

**Season prize**, paid at the start of the off-season: 0.2 × 10 × income(standing
merit). 1st gets 32,000, 10th 19,751, 20th 9,890 and 40th 2,000.

**Other costs**: Build and FitGun ([§3](#3-design-building-and-the-ships-parts)),
Approach 500, reports 100+, **Repaint** (livery and emblem) 1,000.

You start with a balance of **1,500**, an empty staff and a level-5 ship.

---

## 10. Sponsors

You have three sponsor slots. After each race (and in the off-season), **3 new
offers** are drawn from sponsors you do not already hold (`drawOffers`,
`src/career/sponsors.ts`).

- **Fee** per race ≈ `0.05 × income(reputation merit) × wealth`, rounded to 10.
  Wealth is per sponsor and ranges from 0.8 to 1.2. That is about 800 at a
  reputation of 1, 250 at 20 and 50 at 40.
- **Bonus** = 2 × fee, paid in any race where the objective is met.
- **Length**: 5–10 races. A deal runs until it counts down to zero, and **a filled
  slot cannot be replaced** (`locked`).
- Signing is free. An unsigned offer disappears when the next offers are drawn.

Objectives (`objectiveTarget`, `objectiveMet`, `src/career/rules/money.ts`). Each
target is scaled to your reputation:

| Objective    | Met when                                                          | Target at rep 1 / 10 / 20 / 40 |
| ------------ | ----------------------------------------------------------------- | ------------------------------ |
| `place`      | Either ship finishes at or above `2 × rep − 1`                    | 1 / 19 / 39 / 79               |
| `sinkings`   | Your two ships sink at least the target between them              | 4 / 3 / 2 / 1                  |
| `sea`        | Your team's average share of the sea is at least the target %     | 5 / 4 / 3 / 1                  |
| `bothAfloat` | Both ships are still afloat when the storm finishes its 4th close | —                              |

---

## 11. The off-season

These steps run in order when race 10 is recorded (`enterOffseason`):

1. **Title and season news.**
2. **Season prize** paid ([§9](#9-money)).
3. **Winter** (`winter`, `src/career/offseason.ts`):
   - Every **design** level loses 20% of its distance above 5. For example, 90 → 73.
   - Every **fitted** level loses 20% + 20%·(1 − upkeep/20) of its distance
     above 5. That is 40% with no mechanic, so 90 → 56. A fitted level also can
     never end above the wintered design level.
4. **Ageing**, **retirements** and **rookies** ([§5](#5-staff-drivers-designers-mechanics)).
5. Knowledge is redrawn and reports are discarded.
6. Full hiring deals for every role, and new sponsor offers.

Then you act in the off-season screen. **FinishOffseason** lets rivals act,
releases expired contracts, resets points and best places, stores this season's
standings as `previousStanding`, and starts season + 1 at race 1.

---

## 12. Rival teams (the policy)

The other 39 teams follow the same rules and send the same commands you do
(`src/career/policy`). They act at **StartRace** and at **FinishOffseason**,
worst-placed team first. Each team may send up to 40 commands, and on each step
it takes the first of these that applies:

1. **Scout seat** → the weakest seat, by stars. An empty seat counts as −1.
2. **Renew** (off-season only) an expiring employee, unless a better signable candidate is in the deal.
3. **Sign** the best signable candidate rated at least 0.5★ above the current seat holder.
4. **Approach** (only when reputation ≤ 10, 10% chance) a person on a team ranked below, rated ≥ 1★ better than the current holder.
5. **Focus** ([§2](#how-rivals-choose-focus)).
6. **Fit** the first unlocked gun in taste order.
7. **Build** the line with the biggest gap between design and fitted level, if the gap is at least `means.build`.
8. **Sponsor**: sign the offer with the highest fee + 0.5 × bonus.

The owner's **nerve** (1–20) sets the team's spending style (`meansOf`):

|                                         | Timid (nerve 1) | Bold (nerve 20) |
| --------------------------------------- | --------------- | --------------- |
| Least design-fitted gap before building | 12              | 5               |
| Most share of balance on one purchase   | 25%             | 60%             |
| Wage reserve kept, in races             | 6               | 3               |

Teams without an owner use a nerve of 10. Rivals always offer the minimum terms
that sign: the person's preferred length, no fee and the standard clause.

Rival teams start with design near the par level for their standing (`5 + 85 ×
merit`, ±8), fitted levels 0–6 below design, staff matched to their standing, a
balance worth two races of income and 5–10-race sponsors.

---

## 13. The race

The race is a fixed-step simulation at **30 ticks per second**
(`src/sim/fixed.ts`). It runs on a planet of radius 554 m, about 3.9 km² of
surface. Everything in it is seeded from the match seed, so the same setup always
plays out the same way. The player is always ship 0.

**Per race, from the career** (`src/career/fit.ts`):

- **Storm rating** and **heal rating**, each 1–5, seeded per race.
- One `ShipSpec` per ship: the fitted-level values from [§3](#3-design-building-and-the-ships-parts), the mechanic values from [§5](#5-staff-drivers-designers-mechanics) and the hands (`'player'` or a driver's stats).
- An optional **storm speed**, which divides every storm duration. The demo build uses 4.

### 13.1 One tick

`advance` (`src/sim/engine.ts`) runs these steps in order every tick:

1. **Storm.** Update the storm, and drop loot caches when a new phase begins.
2. **Orders.** Bots think, and the player's hands are read.
3. **Sail.** Apply heal and gust requests and throttle penalties, then move every ship and resolve collisions and rams.
4. **Fight.** Apply ram damage, fly cannonballs and score hits, then fire guns.
5. **Storm damage.**
6. **Stores.** Heal timers, gust meter, rigging cuts, loot drift, pickups and spilled holds.
7. **Territory.** Paint and claim, sweep cells outside the storm, then regenerate shields.
8. **Ride.** Cosmetic heave, pitch and roll.
9. **Sinking.** Remove sunk ships and credit the kill.
10. **Tally.** Take samples and check whether the race has ended.

### 13.2 Spawning, the end and placing

**Spawning** (`src/sim/spawn.ts`)

- Berths are spread evenly over water at least 3.7 m deep with 45 m of room.
- Ships are seated along a path through the berths in standing order, so **teammates start side by side**.
- Each ship faces its longest clear run.
- Each ship starts stopped, with:
  - a full magazine and gust meter
  - an empty hold
  - full hull and **0 shield**
  - a **30 m disc of home territory**

**End.** The race ends when every ship still afloat belongs to one team, or
**180 s after the final circle has closed** (overtime).

**Placing** (`finishing`, `src/sim/tally.ts`):

1. Ships still afloat come first, ordered by **sinkings**, then by their team's
   **territory share**, then by ship id.
2. Sunk ships follow, in reverse order of sinking: the last to sink places
   highest.

**Kill credit.** A shot or ram sinking goes to the last ship that hit the sunk
ship. A storm sinking goes to the last hitter only if that hit came less than
8 s earlier.

**Result** (`src/sim/result.ts`)

- Per ship: place, when and by whom it sank, sinkings, volleys fired and volleys landed, damage dealt and taken, and whether it was afloat when the storm finished its 4th close.
- Per team: 7 **sea** samples, the team's share of the water inside the storm at each circle closing.

**After you sink**, the camera follows a living teammate, else whoever sank you,
else the leading ship. You can cycle between living ships, or fast-forward to the
end.

### 13.3 The storm

A closing circle sets the pace (`STORM` in `src/sim/storm.ts`). Phase 0 starts as
the whole planet. In each phase the storm waits, then closes: the centre slides
along a great circle and the radius shrinks linearly. **Every circle contains the
next one.** The final centre is always on open water.

The table shows timings at storm rating 3 (300 s in total):

| Phase | Wait (s) | Close (s) | Circle radius (m) | Planet inside | Damage/s outside                                                 |
| ----- | -------- | --------- | ----------------- | ------------- | ---------------------------------------------------------------- |
| 0     | 39       | 46        | 800               | 44 %          | 1 % of max hull                                                  |
| 1     | 30       | 26        | 480               | 18 %          | 2 %                                                              |
| 2     | 26       | 21        | 320               | 8 %           | 3 %                                                              |
| 3     | 23       | 17        | 220               | 4 %           | 5 %                                                              |
| 4     | 16       | 13        | 150               | 1.8 %         | 7 %                                                              |
| 5     | 13       | 10        | 110               | 1 %           | 9 %                                                              |
| 6     | 10       | 9         | 75                | 0.5 %         | 12 %                                                             |
| final | —        | —         | 75                | —             | 12 %, +4 % for each 10 s that starts, so 16 % at once and rising |

**Storm rating** scales every duration by 1.3 / 1.15 / 1 / 0.85 / 0.7 for
ratings 1–5. Total storm time is 390, 345, 300, 255 or 210 s.

**Effects of being outside the circle:**

- **Damage.** A ship whose centre is outside loses that share of its **max** hull every second, and **the shield does not block it**. A bigger hull loses more points per second but survives for the same time.
- **Territory.** Every 0.5 s, all territory outside the circle is wiped.

### 13.4 Sailing

**Wind does not affect sailing.** Wind, weather and swell
(`src/world/wind.ts`, `weather.ts`, `swell.ts`) drive the sky, the water and how
the ship rocks, but `src/sim` never reads them. There are no points of sail. Ride
motion is cosmetic, and it does not move the muzzle or the hit boxes.

**Movement** (`step`, `src/sim/ship.ts`; `SHIP` and `GUST` in `src/sim/handling.ts`):

|               | Rule                                                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Throttle      | 0–1. The target speed is `throttle × topSpeed` (sails)                                                                                                                         |
| Accelerating  | Speed approaches the target exponentially at rate `gather` (rigging)                                                                                                           |
| Coasting down | Drag of 0.5 /s, which halves speed in about 1.4 s                                                                                                                              |
| Turning       | Yaw rate is `rudder × turnRate × bite` (rudder). The rudder goes hard over when the ship is about 48° off course. `bite` is 55 % when stopped and 100 % from 32 % of top speed |
| Reversing     | Automatic only: when nearly stopped with the bow aground and needing a big turn, the ship backs at 20 % of top speed                                                           |

**Gust (boost)** (`src/sim/gust.ts`)

- A toggle. It can only start with at least **30 %** charge.
- The meter drains 1 /s while on and refills 0.5 /s while off, so **`gustCapacity` (rigging) is seconds of boost**, and a full refill takes twice that long.
- While on:
  - target speed is +12.1 m/s, reached at 26 m/s²
  - turn rate ×1.35
  - **gun spread ×1.6**

**Throttle penalties**

- ×0.6 while a heal is being applied.
- ×0.5 for 4 s after a **scatter** hit cuts your rigging.

**Shoals** (`src/sim/shoal.ts`)

- Depth is checked at 5 points along the hull against a 2.2 m draft.
- Within 2 m of the bottom, the ship grinds slower, can't turn toward shallower water and is eased toward deeper water.
- A move that would put the hull aground is refused, so the ship stops.
- **Running aground never does damage.**

**Collisions and ramming** (`src/sim/contact.ts`; `RAM` in `handling.ts`)

- Each ship is a capsule. Ships bounce off each other, and they resist sideways shoves twice as much as fore-and-aft ones.
- **Ram damage** needs a closing speed above **7.72 m/s**. The blow is `1.994 × (closing − 5.517)`.
- Each ship's share of the blow is `0.3 + 0.7 ×` the other ship's share of the closing speed, so the faster ship takes less.
- The share is then multiplied by where the ship was struck: **bow 0.5, side 1.0, stern 0.75**. It is **capped at 45** per hit.
- Example: a 40 m/s bow into someone's side deals 45 and costs the rammer about 10.
- The same two ships can't ram again until they have separated by 3 m.
- Rams go through the shield like shots.
- **Teammates collide but never damage each other.**

### 13.5 Hull, shield and heals

**Hull** (`src/sim/health.ts`)

- Starts at `hullPoints` (hull line). The ship sinks at 0.
- Smoke shows below 40 % hull, and heavy smoke below 25 %.

**Shield**

- Starts at **0**, with a flat maximum of **100** that does not depend on the ship.
- Shots and rams drain the shield first, then the hull. The storm skips the shield.
- **Regeneration** (`src/sim/holding.ts`) is `shieldRate × min(1, seaShare / 0.01)` per second, where `shieldRate` is the mechanic value.
- `seaShare` is your team's share of the water inside the storm. **At least 1 % gives full regen, and none gives none.** This is the main thing territory does in a fight.

**Heals** (`src/sim/hold.ts`, `src/sim/loot.ts`; `HEAL` in `src/sim/tuning.ts`)

- **Picking up.** Floating heal pickups are collected by sailing within 9.5 m.
- **The hold.** It has **3 slots**. When it is full, a better heal replaces your worst one, and the worst is dropped overboard.
- **Using one.** Tap a slot. After `healTime` seconds (mechanic), hull is restored by `restores × hullPoints × healFactor`. Throttle is ×0.6 throughout, and taking damage does not interrupt it.
- **Sinking.** A sunk ship's hold spills into the sea for others to take.

| Rarity    | Restores | Odds when strewn | Odds in a cache |
| --------- | -------- | ---------------- | --------------- |
| common    | 15 %     | 50 %             | —               |
| rare      | 30 %     | 30 %             | 50 %            |
| epic      | 50 %     | 15 %             | 35 %            |
| legendary | 100 %    | 5 %              | 15 %            |

**Where heals appear:**

- **At the start.** Heals are strewn over open water: about 320 / 480 / 640 / 800 / 960 spots for heal ratings 1–5, and 40 % of spots have a second heal.
- **Caches.** At the start of each of phases 1–6, **8 heals** drop inside the next circle.

### 13.6 Territory (the sea)

Territory works like Paper.io (`src/sim/territory.ts`, `src/sim/enclose.ts`). The
planet is divided into about 393,000 cells of about 3 m each.

**Painting**

- A **5.5 m brush** just ahead of the bow paints cells as yours, taking over enemy cells it passes over.
- It never overwrites a teammate's cells.

**Claiming**

- When the brush reaches your own _older_ territory or a teammate's, the loop closes.
- Everything the loop encloses becomes yours, enemy cells included.
- Cutting across someone's trail just repaints those cells; it is not a kill.

**Losing territory**

- Cells outside the storm are cleared every 0.5 s.
- All of a ship's cells are cleared when it sinks.

**What territory is worth:**

1. **Shield regeneration** ([§13.5](#135-hull-shield-and-heals)).
2. The **placing tiebreak** after sinkings.
3. **Sea money** and the `sea` sponsor objective, from the 7 samples ([§9](#9-money), [§10](#10-sponsors)).

### 13.7 Guns

`GUNS` in `src/sim/handling.ts`:

|                                    | Cannon | Scatter                              | Repeater | Harpoon                | Mortar                                                   |
| ---------------------------------- | ------ | ------------------------------------ | -------- | ---------------------- | -------------------------------------------------------- |
| Damage per ball (× `damageFactor`) | 20     | 8 × **8 pellets**                    | 7        | 80                     | 75                                                       |
| Interval between shots (s)         | 0.42   | 1.0                                  | 0.1      | 1.4                    | 1.3                                                      |
| Magazine                           | 8      | 4                                    | 30       | 1                      | 2                                                        |
| Reload (s, × `reloadFactor`)       | 1.9    | 2.3                                  | 2.0      | 2.1                    | 2.8                                                      |
| Wind-up before the shot (s)        | —      | —                                    | —        | 0.75                   | 0.6                                                      |
| Range (m)                          | 200    | 70                                   | 150      | 240                    | 30–220                                                   |
| Base spread (× `spreadFactor`)     | 0.03   | 0.09                                 | 0.05     | 0                      | 0.02                                                     |
| Damage falls off with range        | yes    | yes                                  | yes      | no                     | no                                                       |
| Special                            | —      | Cuts rigging (throttle ×0.5 for 4 s) | —        | Flattest, fastest shot | Lobbed at 60°; **11 m splash** (60 % weaker at the edge) |

**Firing** (`src/sim/battle.ts`)

- Hold the trigger to fire every interval.
- Wind-up guns commit once the wind-up starts.
- An empty magazine reloads automatically.
- **Mounts** speed up the reload only, not the interval between shots.

**Aim** (`src/sim/gun.ts`)

- The shot follows a sight ray: your camera, or a bot gunner's eye.
- **Lock-on.** If an enemy hull lies within `assistCone` radians of the ray (gun line), within range and not behind land, the shot locks onto it. If several qualify, the one scored best on angle and distance wins.
- **Leading.** A locked shot leads a moving target. The player always gets the lead; bots need the `lead` trick.
- **No lock.** The shot falls where the ray meets the water or land.
- **Spread.** Each ball is jittered within a circle of radius `base spread × spreadFactor (keel) × bot skill penalty × 1.6 if gusting`.

**Flight and damage** (`src/sim/shot.ts`)

- Balls are real ballistic projectiles. **Land blocks shots.**
- **Falloff.** Full damage up to 60 % of range, then a linear drop to 50 % at full range.
- **Mortar splash** hits every non-teammate ship within 11 m.
- **Friendly fire.** A ball that hits a teammate is stopped and does no damage.

### 13.8 Driver stats and the bots

**Your driver's stats** decide how ship 1 sails (`src/sim/driver.ts`; `DRIVER`
and `TRICKS` in `src/sim/tuning.ts`). Each stat scales a value linearly from 1 to 20. Some stats also unlock a **trick** once they reach a threshold.

| Stat       | Scales                                                                                       | Trick unlocked at threshold                                       |
| ---------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| gunnery    | Aim skill. Reaction delay 2.2 → 0.3 s. Spread penalty from about ×15 down to ×1              | **lead** (≥ 8): leads moving targets                              |
| helm       | Chance of dodging an incoming ram                                                            | **dodge** (≥ 12): gusts away when under fire                      |
| nerve      | Breaks off when hull falls below 60 % → 15 %. Wants to fight and hunt more, and to flee less | **healUnderFire** (≥ 12)                                          |
| territory  | Width of claiming loops, 60 → 250 m. Desire to claim                                         | **loops** (≥ 8): **without it the bot never claims territory**    |
| stormcraft | Leaves for the next circle 0 → 25 s early                                                    | **outrun** (≥ 10): gusts to escape the storm                      |
| lookout    | Sight radius 60 → 300 m, for enemies and loot                                                | **returnFire** (≥ 10): fires back beyond 90 m, and holds a grudge |

**Uncle** and other stand-ins have stats of 1–2, so they unlock no tricks: Uncle
never claims territory, never leads shots and sprays wide. Hiring even a modest
driver is a big upgrade.

**How a bot decides** (`src/sim/bot.ts`, `src/sim/utility.ts`)

- **Thinking.** Bots think every 0.2 s. Steering, aim and firing run every tick.
- **Scoring modes.** Each mode is scored as `weight × driver want × urge`. The current mode gets a stickiness bonus.
- **Choosing.** Any mode within about 9 % of the best is a candidate, and one candidate is picked at random, weighted by score.

| Mode  | Weight | When it fires                                                                                |
| ----- | ------ | -------------------------------------------------------------------------------------------- |
| storm | 6      | Near the storm edge, or late for the next circle                                             |
| heal  | 3.5    | Holds a heal, hull below about 72 %, foe 55–90 m+ away                                       |
| flee  | 3.3    | Losing a fight, or just rammed. Heads for cover behind land                                  |
| fight | 2.6    | A foe in sight. Weighs relative strength, grudges and crowding. Always fights within 35–50 m |
| hunt  | 2      | No foe in sight. Follows gunfire heard within 500 m, or weak ships logged earlier            |
| loot  | 1.8    | A useful heal within sight that nobody else is closer to                                     |
| claim | 1.5    | Only with **loops**, never in the final circle. Sails out-and-back "bites" of territory      |
| roam  | 1      | Fallback: wander, and drift toward the storm centre late in the race                         |

**Restraint.** Early in the race bots are reluctant to start fights. Restraint by
storm phase is 0.5, 0.5, 0.45, 0.35, 0.25, 0.1, then 0. While it is above 0, a
bot holds fire except to shoot back at whoever shot it.

**Mood.** Sinking a ship makes a bot bolder, and taking damage makes it more
timid. The effect fades with a 45 s half-life.

**The layers** (`src/sim`):

| Layer                  | Job                                                                                                                                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lookout`              | Picks the nearest visible foe. Land blocks sight. Grudge targets count at half their distance                                                                                                                                               |
| `logbook`              | Remembers 8 sightings for 60 s, used for prey and for areas to avoid                                                                                                                                                                        |
| `placing`              | Scores spots in the next circle to sit in late in the race                                                                                                                                                                                  |
| `storming`             | Storm urgency and where to go                                                                                                                                                                                                               |
| `hunter`               | Gunfire reports, which drive hunt mode                                                                                                                                                                                                      |
| `purser`               | Which heal to use (the cheapest that covers the damage) and when to gust                                                                                                                                                                    |
| `claimer`              | Plans territory loops                                                                                                                                                                                                                       |
| `tactician` + `gunner` | Circles a foe at the gun's preferred standoff: cannon 95, scatter 35, repeater 70, harpoon 170, mortar 140 m. Switches direction every 4–9 s and backs off after contact. **Bots never ram on purpose** (`GUNNERY.rush` is 0 for every gun) |
| `pilot` + `route`      | A\* pathfinding around land, with extra cost near the shore                                                                                                                                                                                 |
| `helmsman`             | Rudder and throttle, avoiding shoals, dodging rams, getting unstuck                                                                                                                                                                         |
| `gunner`               | Aim error that shrinks with gunnery, burst fire, reaction delay                                                                                                                                                                             |

### 13.9 Your controls and HUD

**Controls** (`src/play/game.ts`, `src/ui/sea/input.ts`)

| Input                                                                  | Effect                                                                                                                                                                      |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Virtual stick (left side, or right if left-handed) / WASD / arrow keys | Sets a **course** relative to the camera; the ship turns toward it at its own turn rate. How far you push sets the **throttle** (15 % dead zone). Letting go means coasting |
| Dragging elsewhere                                                     | Turns the camera, which is your aim                                                                                                                                         |
| Fire button / Space                                                    | Hold to fire                                                                                                                                                                |
| Gust button                                                            | Toggles the boost                                                                                                                                                           |
| Heal slot                                                              | Uses that heal                                                                                                                                                              |

You get no skill-based spread and you always get the aim lead, so your aim is as
good as your gun's fitted values allow.

**HUD** (`src/ui/sea/hud.ts`, `readings.ts`, `controls.ts`, `vitals.ts`, `minimap.ts`)

| Readout              | What it shows                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------- |
| Storm clock          | Time to the next close                                                                   |
| Afloat               | Ships still afloat                                                                       |
| **Sea %**            | Your team's share of the water inside the storm, which drives shield regen and sea money |
| Wingman chip         | Your teammate's hull                                                                     |
| Hull and shield bars | Hull, shield, and whether the shield is refilling                                        |
| Fire button          | Rounds left, reload ring and wind-up ring                                                |
| Reticle              | **Locked** (gold), free, or out of range. Its size is your real spread                   |
| Gust ring            | Charge, with a notch at 30 %                                                             |
| Heal slots           | Rarity colours, and a progress ring while healing                                        |
| Screen-edge wash     | Tints deeper the farther outside the storm you are                                       |
| Minimap              | Current circle, next circle and territory                                                |

### 13.10 Notes for designers

- **Wind** is only visual. There is no point-of-sail model.
- **Territory** barely affects placing among ships still afloat (sinkings come first). Its real value is shield regen and sea money.
- **Bots never ram on purpose.** `GUNNERY.rush` is set up per gun but is 0 for all of them.
- **Every bot shares one temper** (`STEADY`, `src/sim/driver.ts`). Only the six driver stats make one bot differ from another.
- **Overtime** does not force fights. Ships sitting inside the final 75 m circle simply wait for the 180 s to run out.
