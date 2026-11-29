import type { Mate, Race } from './status.ts';
import type { Crew } from '../sim/read.ts';
import { SHIELD } from '../sim/tuning.ts';

interface Sea {
  seconds: number;
  crews: readonly Crew[];
}

interface Seat {
  order(): readonly number[];
}

export interface Standings {
  readonly teams: readonly number[];
  readonly places: number[];
  readonly mates: Mate[];
  readonly race: Race;
  made: number;
  seat: number;
}

export function standingsOf(teams: readonly number[]): Standings {
  const mates: Mate[] = [];
  return {
    teams,
    places: teams.map(() => 0),
    mates,
    race: { team: 0, place: 0, of: teams.length, mates },
    made: -1,
    seat: -1,
  };
}

export function raceOf(st: Standings, id: number, sea: Sea, at: Seat): Race {
  const { teams, places, mates, race } = st;
  if (sea.seconds === st.made && id === st.seat) return race;
  [st.made, st.seat] = [sea.seconds, id];
  const crews = new Map(sea.crews.map((c) => [c.id, c]));
  at.order().forEach((k, i) => {
    places[k] = i + 1;
  });
  race.team = teams[id];
  race.place = places[id];
  let n = 0;
  for (let k = 0; k < teams.length; k++) {
    if (teams[k] !== race.team || k === id) continue;
    const c = crews.get(k),
      m = (mates[n++] ??= {
        id: 0,
        hull: 0,
        hullMax: 0,
        shield: 0,
        shieldMax: SHIELD.most,
        place: 0,
      });
    m.id = k;
    m.hull = c?.health.hull ?? 0;
    m.hullMax = c?.health.most ?? 0;
    m.shield = c?.health.shield ?? 0;
    m.place = places[k];
  }
  mates.length = n;
  return race;
}
