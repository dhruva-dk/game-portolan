// Every expected answer in this file is worked out by hand, not read back from
// the code under test. The working is written beside each case, which is why
// this file is the one place in the repository allowed to carry comments
// (tests/repo/comments.test.ts names it and says why).
//
// The design's stat table (src/sim/tuning.ts, DRIVER) maps a stat from 1 to 20
// onto a range of values in even steps:
//
//   value(stat) = at1 + (at20 - at1) * (stat - 1) / 19
//
// Sight:     notice range, lookout 1 sees 60 m, lookout 20 sees 300 m
//            lookout 1  ->  60 + 240 *  0 / 19 =  60.0 m
//            lookout 10 ->  60 + 240 *  9 / 19 = 173.7 m
//            lookout 20 ->  60 + 240 * 19 / 19 = 300.0 m
//
// Breaking:  a bot breaks off from a fight once its hull falls below
//            0.60 - 0.45 * (nerve - 1) / 19 of its most, with its foe close
//            nerve 1  -> 0.60 - 0.45 *  0 / 19 = 60%
//            nerve 10 -> 0.60 - 0.45 *  9 / 19 = 38.7%
//            nerve 20 -> 0.60 - 0.45 * 19 / 19 = 15%
//
// The ships are placed by hand on the sphere: the second ship is put d metres
// from the first along a great circle, so their distance is d by construction
// and not by the code that measures it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hurt, mindOf, placeAtSea, rigged } from '../../../tools/sim/debug.ts';
import { type HeldMatch, heldMatch } from '../../../tools/sim/held.ts';
import { PLAYER } from '../../../src/sim/match.ts';
import type { DriverStats } from '../../../src/sim/setup.ts';
import { calm } from '../../../src/sim/storm.ts';
import { along, bearingAt, type Vec3 } from '../../../src/math/sphere.ts';
import { fromLatLon } from '../../../tools/math/lat-lon.ts';
import { EVEN_SHIP, setupOf, statsWith } from '../setups.ts';
import { OPEN, sail, waters } from '../small.ts';

const BOT = 1;
const SEEDS = [1, 2, 3];

// A bot and the player, the player held still and never firing, on a calm sea
// with no storm. The bot is placed at `bot`, the player `meters` from it along
// the bearing `bearing`.
function pair(
  seed: number,
  stats: DriverStats,
  bot: Vec3,
  meters: number,
  bearing: number
): HeldMatch {
  const m = heldMatch(
    setupOf(seed, { teams: 2, perTeam: 1, player: true, stats }),
    waters
  );
  rigged(m.state, { storm: () => calm(bot) });
  const player = along(bot, bearingAt(bot, bearing), meters).p;
  placeAtSea(m.state, { at: player, bearing: bearing + Math.PI }, [
    {
      at: bot,
      heading: bearingAt(bot, bearing + Math.PI / 2),
      fixedHelm: null,
    },
  ]);
  return m;
}

// Over the first second (five of the bot's 0.2 s decisions), did the bot take
// the player as its foe, and did it fire at all?
function firstSecond(m: HeldMatch): { saw: boolean; fired: number } {
  let saw = false,
    fired = 0;
  sail(m, 1, (k) => {
    if (mindOf(k.state, BOT)?.foe === PLAYER) saw = true;
    fired += k.view.last().shots.filter((s) => s.shooter === BOT).length;
  });
  return { saw, fired };
}

// A straight lane of open water on the test planet: from `bot`, along
// `bearing`, the sea is at least 5 m deep every 5 m out to `long` metres, so
// nothing stands between the two ships wherever the second is put on it.
// Found by walking the planet, not by asking the bot's own sight code.
function lane(long: number): { bot: Vec3; bearing: number } {
  for (let lat = -1.4; lat <= 1.4; lat += 0.02)
    for (let lon = -3.1; lon <= 3.1; lon += 0.02) {
      const bot = fromLatLon(lat, lon);
      for (let k = 0; k < 16; k++) {
        const bearing = (k * Math.PI) / 8,
          way = bearingAt(bot, bearing);
        let open = true;
        for (let s = 0; s <= long && open; s += 5)
          open = waters.depth(along(bot, way, s).p) >= 5;
        if (open) return { bot, bearing };
      }
    }
  throw new Error(`no ${long} m lane of open water on the test planet`);
}

// Five metres either side of the hand-worked range. In one second from rest
// neither ship moves anywhere near five metres, so the margin is the ships'
// drift, not slack in the rule.
const SIGHT = [
  { lookout: 1, range: 60 },
  { lookout: 10, range: 60 + (240 * 9) / 19 },
  { lookout: 20, range: 300 },
];

test('a bot sees a ship 5 m inside its notice range, worked by hand from its lookout (1: 60 m, 10: 173.7 m, 20: 300 m), and not one 5 m outside it', () => {
  for (const { lookout, range } of SIGHT) {
    const { bot, bearing } = lane(range + 10);
    for (const seed of SEEDS) {
      const stats = statsWith({ lookout });
      const inside = firstSecond(pair(seed, stats, bot, range - 5, bearing)),
        outside = firstSecond(pair(seed, stats, bot, range + 5, bearing));
      assert.ok(
        inside.saw,
        `lookout ${lookout}, seed ${seed}: ${range - 5} m not seen`
      );
      assert.ok(
        !outside.saw && outside.fired === 0,
        `lookout ${lookout}, seed ${seed}: ${range + 5} m seen or fired on`
      );
    }
  }
});

// Somewhere on the test planet, two points of water at least 5 m deep, 120 m
// apart, with land between them: every point of a 30 m stretch of the line
// stands at least 4 m above the sea. Found by walking the planet, not by
// asking the bot's own sight code.
function behindAnIsland(): { bot: Vec3; bearing: number } {
  const d = 120;
  for (let lat = -1.4; lat <= 1.4; lat += 0.02)
    for (let lon = -3.1; lon <= 3.1; lon += 0.02) {
      const bot = fromLatLon(lat, lon);
      if (waters.depth(bot) < 5) continue;
      for (let k = 0; k < 16; k++) {
        const bearing = (k * Math.PI) / 8,
          way = bearingAt(bot, bearing),
          at = (s: number) => along(bot, way, s).p;
        if (waters.depth(at(d)) < 5) continue;
        let run = 0;
        for (let s = 10; s <= d - 10 && run < 30; s += 2)
          run = -waters.depth(at(s)) >= 4 ? run + 2 : 0;
        if (run >= 30) return { bot, bearing };
      }
    }
  throw new Error('no island between two points of water on the test planet');
}

test('a ship 120 m off, well inside a lookout-10 bot’s 173.7 m, is not seen with land between them', () => {
  const { bot, bearing } = behindAnIsland();
  for (const seed of SEEDS) {
    const hid = firstSecond(
      pair(seed, statsWith({ lookout: 10 }), bot, 120, bearing)
    );
    assert.ok(!hid.saw && hid.fired === 0, `seed ${seed}`);
  }
});

// The bot and the player 100 m apart in open water, well inside the 130 m
// within which a foe counts as close. The bot is given a few seconds to take
// the player as its foe and close on it, then its hull is set by hand and it
// is given four more seconds to decide.
function after(nerve: number, hull: number, seed: number): Set<string> {
  const m = pair(seed, statsWith({ nerve }), OPEN, 100, seed);
  sail(m, 3);
  hurt(m.state, BOT, EVEN_SHIP.hullPoints * (1 - hull));
  const modes = new Set<string>();
  sail(m, 4, (k) => {
    const mode = mindOf(k.state, BOT)?.mode;
    if (mode) modes.add(mode);
  });
  return modes;
}

// Hull shares kept well clear of each threshold, so that the test checks the
// rule and not its last decimal:
//   80% is above every threshold (60%, 38.7%, 15%): no bot flees.
//   25% is below nerve 1's 60% and nerve 10's 38.7%: those two flee;
//       it is above nerve 20's 15%: that one stays.
const BREAKING = [
  { nerve: 1, hull: 0.8, flees: false },
  { nerve: 1, hull: 0.25, flees: true },
  { nerve: 10, hull: 0.8, flees: false },
  { nerve: 10, hull: 0.25, flees: true },
  { nerve: 20, hull: 0.8, flees: false },
  { nerve: 20, hull: 0.25, flees: false },
];

test('a bot with its foe close flees below its breaking point, worked by hand from its nerve (1: 60%, 10: 38.7%, 20: 15% of its hull), and not above it', () => {
  for (const { nerve, hull, flees } of BREAKING)
    for (const seed of SEEDS) {
      const modes = after(nerve, hull, seed);
      assert.equal(
        modes.has('flee'),
        flees,
        `nerve ${nerve} at ${hull * 100}% hull, seed ${seed}: ${[...modes].join(', ')}`
      );
    }
});
