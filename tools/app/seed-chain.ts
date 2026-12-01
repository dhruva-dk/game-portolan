import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEMO, demoCareer } from '../../src/app/demo.ts';
import { uniform } from '../../src/career/draw.ts';
import { driverStats } from '../../src/career/fit.ts';
import { ordinal } from '../../src/career/paper.ts';
import { personOf } from '../../src/career/people.ts';
import { standings } from '../../src/career/rules/standing.ts';
import { YOURS } from '../../src/career/state.ts';
import { drawnPeak, shape, stars } from '../../src/career/rules/person.ts';
import { HEADCOUNT, PERSON, STAND_IN } from '../../src/career/tuning.ts';
import { seedOf } from '../../src/planet/seeds.ts';
import { spreadBy } from '../../src/sim/bot/aim.ts';
import { driver } from '../../src/sim/bot/driver.ts';
import { AIM, AIMING } from '../../src/sim/bot/tuning.ts';
import type { DriverStats } from '../../src/sim/setup.ts';
import type { DuelTally } from '../sim/figures.ts';

type Duels = {
  tally: DuelTally;
  duels: {
    sides: readonly number[];
    figures: {
      winner: number | null;
      timeToSink: number | null;
      ships: { shots: number; landed: number }[];
    };
  }[];
};

const [duelsPath, outDir = 'evidence/duel'] = process.argv.slice(2);
if (!duelsPath) throw new Error('usage: seed-chain.ts <duels.json> [out dir]');

const career = demoCareer();
if (career === null) throw new Error('the demo career was refused');
const id = DEMO.approach,
  seed = DEMO.team.seed,
  person = personOf(career, id);
if (person === null) throw new Error(`no person ${id}`);

const level = HEADCOUNT.freeAgentLevel;
const overall = uniform(level.lo, level.hi, seed, 'person', id, 'level');
const spikiness = uniform(
  PERSON.spikiness.lo,
  PERSON.spikiness.hi,
  seed,
  'person',
  id,
  'spikiness'
);
const raw = person.peak.map((_, i) =>
  uniform(PERSON.shape.lo, PERSON.shape.hi, seed, 'person', id, 'shape', i)
);
const peak = drawnPeak(seed, id, person.peak.length, level);
if (peak.join() !== person.peak.join())
  throw new Error(`redrawn peak ${peak} is not the saved ${person.peak}`);

const behaviour = (stats: DriverStats) => {
  const t = driver(stats);
  return {
    notice: t.notice,
    react: t.react,
    missAt100m: AIM.error * (1 - AIMING.missBySkill * t.gunnery) * 100,
    spread: spreadBy(t.gunnery),
    fight: t.wants.fight,
    flee: t.wants.flee,
    run: t.run,
    tricks: Object.entries(t.tricks)
      .filter(([, on]) => on)
      .map(([name]) => name),
  };
};

const duels = JSON.parse(readFileSync(duelsPath, 'utf8')) as Duels;
const sideTotals = (side: number) =>
  duels.duels.reduce(
    (sum, d) => {
      const at = d.sides.indexOf(side);
      const ship = d.figures.ships[at];
      return {
        shots: sum.shots + (ship?.shots ?? 0),
        hits: sum.hits + (ship?.landed ?? 0),
      };
    },
    { shots: 0, hits: 0 }
  );

const chain = {
  seed,
  seedNumber: seedOf(seed),
  person: { id, name: person.name, age: person.age, peakAge: person.peakAge },
  draws: {
    level: overall,
    spikiness,
    shapeRaw: raw,
    shape: shape(raw),
    reach: PERSON.reach,
  },
  peak,
  current: person.stats,
  stars: stars(person.stats),
  brackgate: behaviour(driverStats(person.stats)),
  standIn: behaviour(STAND_IN),
  duel: {
    tally: duels.tally,
    brackgate: sideTotals(0),
    standIn: sideTotals(1),
  },
};
writeFileSync(
  join(outDir, 'chain.json'),
  `${JSON.stringify(chain, null, 2)}\n`
);

const f1 = (x: number) => x.toFixed(1),
  f2 = (x: number) => x.toFixed(2),
  pct = (h: number, s: number) =>
    s === 0 ? '-' : `${Math.round((100 * h) / s)}%`;
const STAT_NAMES = 'gunnery, helm, nerve, territory, stormcraft, lookout';
const B = chain.brackgate,
  U = chain.standIn,
  T = chain.duel;

const box = (
  x: number,
  y: number,
  w: number,
  title: string,
  rows: readonly string[]
) => {
  const h = 44 + rows.length * 20;
  const text = rows
    .map(
      (r, i) =>
        `<text x="${x + 14}" y="${y + 50 + i * 20}" class="row">${escape(r)}</text>`
    )
    .join('');
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" class="box"/><text x="${x + 14}" y="${y + 24}" class="title">${escape(title)}</text>${text}`;
};
const arrow = (x1: number, y1: number, x2: number, y2: number) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="arrow" marker-end="url(#head)"/>`;
const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const W = 1280;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="540" viewBox="0 0 ${W} 540" font-family="Helvetica, Arial, sans-serif">
<style>.box{fill:#f7f5ef;stroke:#3a4a5a;stroke-width:1.5}.title{font-size:16px;font-weight:700;fill:#1b2530}.row{font-size:13px;fill:#1b2530;font-family:Menlo,monospace;white-space:pre}.arrow{stroke:#3a4a5a;stroke-width:2}.cap{font-size:12px;fill:#55606b}</style>
<defs><marker id="head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#3a4a5a"/></marker></defs>
<rect width="${W}" height="540" fill="#ffffff"/>
${box(20, 20, 280, '1. Career seed', [`"${seed}"`, `seedOf → ${chain.seedNumber}`, 'typed once at New Career'])}
${arrow(300, 60, 340, 60)}
${box(340, 20, 420, `2. Keyed draws for person ${id}`, [
  `draw("${seed}", "person/${id}/level") → ${f2(overall)}`,
  `draw(…, "person/${id}/spikiness") → ${f2(spikiness)}`,
  `draw(…, "person/${id}/shape/0..5") →`,
  `  [${raw.map(f2).join(', ')}]`,
  'no stream: each value is hash(seed, key)',
])}
${arrow(760, 60, 800, 60)}
${box(800, 20, 460, `3. ${person.name}, peak stats`, [
  `stat = round(level + ${PERSON.reach}·spikiness·shape)`,
  `peak    [${peak.join(', ')}]`,
  `age ${person.age}, peak age ${person.peakAge}`,
  `now     [${person.stats.join(', ')}]  ★${chain.stars}`,
  `(${STAT_NAMES})`,
])}
${arrow(1030, 190, 1030, 230)}
${box(640, 230, 620, '4. Stats → how the bot sails (src/sim/bot/driver.ts)', [
  `                     ${person.name.padEnd(14)} Uncle (stand-in)`,
  `notices a foe at     ${(f1(B.notice) + ' m').padEnd(14)} ${f1(U.notice)} m`,
  `waits before firing  ${(f2(B.react) + ' s').padEnd(14)} ${f2(U.react)} s`,
  `aim miss at 100 m    ${(f1(B.missAt100m) + ' m').padEnd(14)} ${f1(U.missAt100m)} m`,
  `pellet spread        ${('×' + f2(B.spread)).padEnd(14)} ×${f2(U.spread)}`,
  `wants fight / flee  ${(f2(B.fight) + ' / ' + f2(B.flee)).padEnd(14)} ${f2(U.fight)} / ${f2(U.flee)}`,
  `breaks off at hull   ${(Math.round(B.run * 100) + '%').padEnd(14)} ${Math.round(U.run * 100)}%`,
  `tricks               ${B.tricks.length} of 6        ${U.tricks.length} of 6`,
])}
${arrow(640, 330, 600, 330)}
${box(20, 230, 580, '5. Duel: same level-50 ship, same cannon (npm run sim)', [
  `${T.tally.duels} duels: ${duels.duels.length / 2} match seeds × both starting spots`,
  `${person.name} wins  ${T.tally.wins[0]}`,
  `Uncle wins        ${T.tally.wins[1]}`,
  `neither           ${T.tally.none}`,
  `ended by the storm ${T.tally.storm} (${T.tally.stormUnfired} with no shot fired)`,
  `hits / shots      ${person.name} ${T.brackgate.hits}/${T.brackgate.shots} (${pct(T.brackgate.hits, T.brackgate.shots)})`,
  `                  Uncle ${T.standIn.hits}/${T.standIn.shots} (${pct(T.standIn.hits, T.standIn.shots)})`,
  `median time to sink ${T.tally.timeToSink === null ? '-' : f1(T.tally.timeToSink) + ' s of fighting'}`,
])}
<text x="20" y="460" class="cap">Every number above is printed by tools/app/seed-chain.ts from the code at this commit; the duel tally is read from the duels.json that</text>
<text x="20" y="478" class="cap">npm run sim -- evidence/duel/brackgate-vs-uncle.json --runs 20 writes. Step 2 is re-drawn and checked against the saved career before anything is drawn.</text>
<text x="20" y="510" class="cap">${person.name} is the driver demo mode approaches: he heads the shortlist of the demo team (seed "${seed}", ${ordinal(standings(career)[YOURS])} of ${career.teams.length} after five races).</text>
</svg>
`;
writeFileSync(join(outDir, 'chain.svg'), svg);
console.log(JSON.stringify(chain, null, 2));
