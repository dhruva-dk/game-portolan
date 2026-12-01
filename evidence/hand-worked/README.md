# Bot decisions checked against hand-worked answers

`tests/sim/bot/hand-worked.test.ts` runs in `npm test`. Each expected answer comes from the design's stat table (`DRIVER` in `src/sim/tuning.ts`) worked through by hand, and from geometry, not from the code under test. The table maps a stat from 1 to 20 onto a range in even steps:

```
value(stat) = value at 1 + (value at 20 − value at 1) × (stat − 1) / 19
```

This is the one file in the repository allowed to carry comments, so that the working sits beside each case. `tests/repo/comments.test.ts` names the file with its reason, and fails if the file stops needing its exemption.

## How the cases are built

- **Real matches.** Each case is a real match on the test planet: one bot and the player's ship, the player held still and never firing, a calm sea, no storm.
- **Distance by construction.** The player is placed a chosen number of metres from the bot along a great circle. Their distance is set by construction, not measured by the code under test.
- **Lanes and land found by walking the planet.** The test searches the planet for a straight lane of water at least 5 m deep, long enough for the range under test. For the land case, it searches for two points of water 120 m apart with a 30 m stretch of land at least 4 m high between them. Neither search uses the bot's own sight code.
- **Seeds.** Every case runs on match seeds 1, 2 and 3.

## Results

**Sight: lookout sets how far a bot notices a ship.** Notice range = 60 m + 240 m × (lookout − 1) / 19. The bot gets one second, five of its 0.2 s decisions, from a standing start.

| Lookout | Hand-worked range | Ship 5 m inside | Ship 5 m outside |
|---|---|---|---|
| 1 | 60 m | seen, 3 of 3 seeds | not seen and not fired on, 3 of 3 |
| 10 | 173.7 m | seen, 3 of 3 | not seen and not fired on, 3 of 3 |
| 20 | 300 m | seen, 3 of 3 | not seen and not fired on, 3 of 3 |

**Land in the way.** A lookout-10 bot, 120 m from the player, well inside its 173.7 m, with land between them: not seen and not fired on, 3 of 3 seeds.

**Breaking off: nerve sets the hull share at which a bot flees.** Breaking point = 60% − 45% × (nerve − 1) / 19 of its hull. The bot and the player start 100 m apart, inside the 130 m within which a foe counts as close. After three seconds the bot's hull is set by hand, and it has four seconds to decide. The hull values are kept well clear of each threshold, so the test checks the rule and not its last decimal.

| Nerve | Hand-worked breaking point | At 80% hull | At 25% hull |
|---|---|---|---|
| 1 | 60% | does not flee, 3 of 3 | flees, 3 of 3 |
| 10 | 38.7% | does not flee, 3 of 3 | flees, 3 of 3 |
| 20 | 15% | does not flee, 3 of 3 | does not flee, 3 of 3 |

All three tests pass: `run.txt`.

## What writing them found

The first version of the sight test failed: a lookout-10 bot did not see a ship 168.7 m away. The test had put that ship along a fixed bearing from the widest patch of water. On that bearing the sea ends near 150 m, so the ship had been placed on land, and the bot was right not to see it. The test now searches for a lane of water long enough for each range.

## What they do not check

- **Fight or not.** Whether a bot chooses to fight a ship it sees depends on about eight things together: nerve, mood, the difference in hull and shield, other ships near, grudges, the storm's restraint, distance and momentum. Working that score out by hand would only retype the code, so these tests check the two rules the design states plainly: how far a bot sees, and when it breaks off.
- **A timid bot facing a fresh foe.** As designed, a nerve-1 bot at full hull that has not been hit does not flee. Fleeing comes only from losing or from being hit. No test asks whether that is the right behaviour.

## Reproduce

```sh
node --test tests/sim/bot/hand-worked.test.ts
```
