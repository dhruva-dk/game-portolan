import {
  type MatchState,
  PLAYER,
  type Report,
  startMatch,
  stepMatch,
  type Sunk,
  switched,
} from '../sim/match.ts';
import type { End } from './status.ts';
import { ENDING_CAMERA } from './tuning.ts';
import type { Game } from './game.ts';

export type Table = {
  view: Game['view'];
  alive(): readonly number[];
  race(): Report['race'] | null;
  sinkings(): readonly Sunk[];
  share(): number;
};

export interface Referee {
  readonly game: Table;
  readonly report: Report;
  m: MatchState | null;
  of: number;
  watching: boolean;
  pick: (() => number | null) | null;
  followed: number | null;
}

export const refereeOf = (game: Table): Referee => ({
  game,
  report: {
    sinkings: [],
    alive: [],
    share: 0,
    race: { teams: [], over: false, place: 0 },
  },
  m: null,
  of: 0,
  watching: false,
  pick: null,
  followed: null,
});

const watchedIn = (r: Referee, s: MatchState) =>
  r.watching ? (r.followed ?? s.watch) : PLAYER;

const aim = (r: Referee, s: MatchState) =>
  r.game.view({
    watch: watchedIn(r, s),
    hands: s.phase === 'fighting',
    look: s.phase === 'fighting' || r.watching,
    end:
      s.phase === 'won'
        ? 'won'
        : s.phase === 'spectating' && !r.watching
          ? 'sunk'
          : null,
  });

export function beginRefereeing(r: Referee) {
  r.m = startMatch();
  r.of = r.game.alive().length;
  r.watching = false;
  r.pick = null;
  r.followed = null;
  aim(r, r.m);
}

export const watchedBy = (r: Referee) => (r.m ? watchedIn(r, r.m) : PLAYER);

export function watchShips(r: Referee, chosen?: () => number | null) {
  if (!r.m || r.m.phase !== 'spectating') return;
  r.watching = true;
  r.pick = chosen ?? null;
  r.followed = r.pick?.() ?? null;
  aim(r, r.m);
}

export function switchShip(r: Referee, by: number) {
  if (!r.m || !r.watching) return;
  if (r.followed !== null) r.m = { ...r.m, watch: r.followed };
  r.pick = null;
  r.followed = null;
  r.m = switched(r.m, r.game.alive(), by);
  aim(r, r.m);
}

export function refereed(r: Referee, dt: number): End | null {
  const { game, report } = r;
  const race = game.race();
  if (!r.m || !race) return null;
  const was = r.m;
  report.sinkings = game.sinkings();
  report.alive = game.alive();
  report.share = game.share();
  report.race = race;
  const m = (r.m = stepMatch(r.m, report, dt));
  const lost =
    r.pick !== null &&
    r.followed !== null &&
    !report.alive.includes(r.followed);
  if (lost) r.followed = r.pick?.() ?? null;
  if (lost || m.watch !== was.watch || m.phase !== was.phase) aim(r, m);
  if (m.phase === 'fighting' || m.place === null) return null;
  const how = m.phase === 'won' ? 'won' : (m.sunk?.cause ?? 'shot');
  return {
    how,
    gun: m.phase === 'won' ? null : (m.sunk?.gun ?? null),
    place: m.place,
    of: r.of,
    share: m.share,
    afloat: report.alive.length,
    settled: m.since >= ENDING_CAMERA[m.phase === 'won' ? 'won' : 'sunk'].beat,
    over: m.over,
  };
}
