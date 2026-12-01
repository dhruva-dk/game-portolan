# Keyed draws against named streams

Every value the career generates is a keyed draw, `draw(seed, ...keys)` in `src/career/draw.ts`. It hashes the career seed and a name such as `person/163/level`. The alternative was the earlier career's named streams, `src/career/dice.ts` at the tag `parked/manager`. A stream such as `growth` is one generator per seed, and each use steps its counter, so a person's value depends on how many draws came before it.

`order-check.ts` asks both designs the same question: does a person's growth draw stay the same when people are drawn in reverse order, or when person 3 is left out?

- `streams-parked-manager.txt`: named streams. Every person's value moves with the order, and leaving out person 3 shifts everyone after them. **FAIL**, exit 1.
- `keyed-main.txt`: keyed draws on `main`. Every value is the same in all three orders. **PASS**, exit 0.

So with streams, adding one person to a league, or generating teams in another order, changes every later person in a seed. With keys, a seed word names the same world however it is built. `tests/career/draw.test.ts` ("draws do not depend on the order they are made in") checks the same property on every `npm test`.

## Reproduce

From the repository root. The script picks whichever design the tree it is pointed at has:

```sh
git worktree add --detach /tmp/portolan-streams parked/manager
node evidence/seed/order-check.ts /tmp/portolan-streams   # FAIL, exit 1
node evidence/seed/order-check.ts .                       # PASS, exit 0
git worktree remove --force /tmp/portolan-streams
```
