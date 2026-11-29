import { clamp } from '../math/scalar.ts';
import type { End } from '../play/status.ts';
import { MOTION } from '../ui/base/tokens.ts';
import { pausable, type Paused, type SeaPhase } from './race-phase.ts';

export type RaceScreen = {
  readonly phase: SeaPhase;
  readonly paused: boolean;
  readonly sheet: Paused;
  readonly map: boolean;
  readonly released: number;
  readonly offered: boolean;
  readonly judged: boolean;
  readonly forfeited: boolean;
  readonly begun: boolean;
  readonly refused: boolean;
};

export type RaceEvent =
  | { type: 'Begin' }
  | { type: 'Pause'; tapped: boolean }
  | { type: 'Resume'; at: number }
  | { type: 'Replay'; at: number }
  | { type: 'Forfeit' }
  | { type: 'Settings' }
  | { type: 'Back' }
  | { type: 'Map' }
  | { type: 'CloseMap' }
  | { type: 'Gust'; short: boolean }
  | { type: 'Watch' }
  | { type: 'Result' }
  | { type: 'Ended'; end: End }
  | { type: 'Done' };

export type RaceEffect =
  | { type: 'begin' }
  | { type: 'openPause'; forfeit: boolean; tapped: boolean; shows: boolean }
  | { type: 'closePause' }
  | { type: 'showSettings' }
  | { type: 'hideSettings' }
  | { type: 'showMap' }
  | { type: 'closeMap' }
  | { type: 'replayGuide' }
  | { type: 'forfeitGame' }
  | { type: 'watchLeader' }
  | { type: 'settle' }
  | { type: 'judge' }
  | { type: 'sink' }
  | { type: 'offer' }
  | { type: 'finish'; forfeited: boolean; settling: boolean };

type Raced = { state: RaceScreen; effects: RaceEffect[] };

export const startRace = (): RaceScreen => ({
  phase: 'sailing',
  paused: false,
  sheet: 'playing',
  map: false,
  released: -Infinity,
  offered: false,
  judged: false,
  forfeited: false,
  begun: false,
  refused: false,
});

export const paceOf = (s: RaceScreen, at: number) =>
  s.paused ? 0 : clamp((at - s.released) / MOTION.paused.release);

const still = (state: RaceScreen): Raced => ({ state, effects: [] });

function finished(s: RaceScreen, before: RaceEffect[] = []): Raced {
  if (s.phase === 'over') return { state: s, effects: before };
  return {
    state: { ...s, phase: 'over' },
    effects: [
      ...before,
      {
        type: 'finish',
        forfeited: s.forfeited,
        settling: s.phase === 'settling',
      },
    ],
  };
}

function ended(s: RaceScreen, end: End): Raced {
  const judging = !s.judged && (end.how === 'won' || end.over);
  const judged: RaceEffect[] = judging ? [{ type: 'judge' }] : [];
  if (judging) s = { ...s, judged: true };
  if (s.phase === 'over' || s.phase === 'settling')
    return { state: s, effects: judged };
  if (end.how === 'won')
    return end.settled ? finished(s, judged) : { state: s, effects: judged };
  const effects = [...judged];
  if (s.phase === 'sailing') {
    s = { ...s, phase: 'sunk', paused: false, map: false };
    effects.push({ type: 'sink' });
  }
  if (end.over) return finished(s, effects);
  if (end.settled && !s.offered) {
    s = { ...s, offered: true };
    effects.push({ type: 'offer' });
  }
  return { state: s, effects };
}

export function raced(s: RaceScreen, e: RaceEvent): Raced {
  switch (e.type) {
    case 'Begin':
      return { state: { ...s, begun: true }, effects: [{ type: 'begin' }] };
    case 'Pause':
      if (s.paused || !pausable(s.phase)) return still(s);
      return {
        state: {
          ...s,
          paused: true,
          sheet: s.sheet === 'playing' ? 'paused' : s.sheet,
        },
        effects: [
          {
            type: 'openPause',
            forfeit: s.phase === 'sailing',
            tapped: e.tapped,
            shows: s.sheet === 'playing',
          },
        ],
      };
    case 'Resume':
      if (s.sheet === 'playing') return still(s);
      return {
        state: { ...s, sheet: 'playing', paused: false, released: e.at },
        effects: [{ type: 'closePause' }],
      };
    case 'Replay':
      if (s.sheet === 'playing') return still(s);
      return {
        state: { ...s, sheet: 'playing', paused: false, released: e.at },
        effects: [{ type: 'closePause' }, { type: 'replayGuide' }],
      };
    case 'Forfeit':
      if (s.sheet === 'playing') return still(s);
      return {
        state: {
          ...s,
          sheet: 'playing',
          paused: false,
          released: -Infinity,
          forfeited: true,
        },
        effects: [{ type: 'closePause' }, { type: 'forfeitGame' }],
      };
    case 'Settings':
      if (s.sheet !== 'paused') return still(s);
      return {
        state: { ...s, sheet: 'settings' },
        effects: [{ type: 'showSettings' }],
      };
    case 'Back':
      if (s.sheet !== 'settings') return still(s);
      return {
        state: { ...s, sheet: 'paused' },
        effects: [{ type: 'hideSettings' }],
      };
    case 'Map':
      return { state: { ...s, map: true }, effects: [{ type: 'showMap' }] };
    case 'CloseMap':
      if (!s.map) return still(s);
      return { state: { ...s, map: false }, effects: [{ type: 'closeMap' }] };
    case 'Gust':
      return still(e.short && !s.refused ? { ...s, refused: true } : s);
    case 'Watch':
      if (s.phase !== 'sunk') return still(s);
      return {
        state: { ...s, phase: 'watching' },
        effects: [{ type: 'watchLeader' }],
      };
    case 'Result':
      if (s.phase !== 'sunk' && s.phase !== 'watching') return still(s);
      return {
        state: { ...s, phase: 'settling', map: false },
        effects: [{ type: 'settle' }],
      };
    case 'Ended':
      return ended(s, e.end);
    case 'Done':
      return finished(s);
  }
}
