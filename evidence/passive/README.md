# A ship that never moves places better than one that sails

The player found this by hand: in one race they stopped in an enclosed lagoon with a level-5 ship and finished 4th of 80. This folder checks whether that was luck.

## What was run

`tools/career/passive.ts` starts a new career for each of 40 seeds (`passive-1` to `passive-40`) and races its first race, season 1 race 1, twice. Each run has 80 ships and the player's level-5 starting ship:

- `still`: the player's ship is given no input for the whole race, as if the iPad were put down.
- `bot`: the same ship on the same planet against the same field, sailed by the game's bot with every stat at 10. That is a mid-table driver, better than the Uncle who drives the second ship.

The other 79 ships are the same in both runs. Each row of `runs.jsonl` is one race: the player's place, when and by whom they were sunk (`sunkBy` null means the storm), the damage they took, and the race hash.

## Result

| | still | bot (stats 10) |
|---|---|---|
| median place of 80 | 28 | 52 |
| best place | 3 | 11 |
| top 10 finishes | 5 of 40 | 0 of 40 |
| top 20 finishes | 16 of 40 | 5 of 40 |
| sunk by the storm, not a ship | 21 of 40 | 1 of 40 |
| median time afloat | 102 s | 56 s |

The motionless ship placed better than the bot in 26 of the 40 seeds. Its five best finishes (3rd, 8th, 9th, 9th, 10th) were all ships that took no damage at all and were sunk by the storm after three minutes. Place is set by the order ships sink, so a ship that nobody finds outlasts ships that go looking for a fight. A ship that gives no input also lays no territory, but territory does not decide place.

So the game, as tuned, rewards hiding. Nothing in `npm test` checks that sailing well beats not sailing. The fix belongs in the rules (what sets place, or how the storm and bots find a ship that has gone still), not in a test.

## Reproduce

From the repository root, with Node 22.18 or newer (these runs used Node 26.11.1). Each race takes about 10 s, so the loop starts eight processes:

```sh
for i in 0 1 2 3 4 5 6 7; do
  node tools/career/passive.ts race passive $((i*5+1)) $((i*5+5)) /tmp/passive-$i.jsonl &
done; wait
node tools/career/passive.ts summary /tmp/passive-*.jsonl
```

The summary should equal `summary.json`, and each race's hash should match its row in `runs.jsonl`. A race is deterministic for its seed, so the order the processes finish in does not matter.
