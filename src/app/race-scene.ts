import { pageHost, settleSlice } from '../ui/base/frames.ts';
import type { Hearing } from '../audio/listen.ts';
import { matchSetup } from '../career/fit.ts';
import { seatHolder } from '../career/people.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import { teamLivery } from '../play/livery-look.ts';
import { linesOf } from '../career/guide.ts';
import { GUST_NOTCH } from '../play/status.ts';
import { IDLE } from '../play/thumbs.ts';
import { createSeaFacts } from './race-guide-facts.ts';
import {
  beginRefereeing,
  refereeOf,
  refereed,
  switchShip,
  watchShips,
  watchedBy,
} from '../play/referee.ts';
import { loaded } from '../render/load.ts';
import type { Snapshot } from '../render/snapshot.ts';
import { PLAYER } from '../sim/match.ts';
import type { MatchResult } from '../sim/result.ts';
import type { MatchSetup } from '../sim/setup.ts';
import { shoresOf } from '../ui/globe/coasts.ts';
import { createGlobe } from '../ui/globe/globe.ts';
import { MOTION } from '../ui/base/tokens.ts';
import { onBeats } from '../ui/base/beats.ts';
import { now } from '../ui/base/clock.ts';
import { hold, type Clocked } from '../ui/base/hold.ts';
import { wait } from '../ui/base/timers.ts';
import { onPressed } from '../ui/base/touch.ts';
import { fade, uiLayer, viewport } from '../ui/base/page.ts';
import { createVeil } from '../ui/widgets/veil.ts';
import { createAfter } from '../ui/sea/sunk-menu.ts';
import { createHud, type HudState } from '../ui/sea/hud.ts';
import { createPause } from '../ui/sea/pause.ts';
import { createSettling } from '../ui/sea/fast-forward.ts';
import { createStick } from '../ui/sea/stick.ts';
import { lerp } from '../math/scalar.ts';
import { seaScreen, teamWon } from './race-phase.ts';
import {
  paceOf,
  raced,
  startRace,
  type RaceEffect,
  type RaceScreen,
  type RaceEvent,
} from './race-screen.ts';
import { settingsCalls } from './settings-calls.ts';
import type { Services } from './services.ts';
import { edge, watch } from '../ui/base/trace.ts';
import { createGuide } from '../ui/guide/guide.ts';

export interface AtSea {
  readonly race: RaceScreen;
  readonly effects: readonly RaceEffect[];
  readonly status: HudState;
  readonly hearing: Hearing;
  readonly left: boolean | null;
  readonly stats: boolean | null;
}

export type AtSeaEvent =
  | { readonly type: 'Race'; readonly event: RaceEvent }
  | {
      readonly type: 'Heard';
      readonly status: HudState;
      readonly hearing: Hearing;
    }
  | { readonly type: 'Kept'; readonly left: boolean; readonly stats: boolean };

export const unsailed = (status: HudState, hearing: Hearing): AtSea => ({
  race: startRace(),
  effects: [],
  status,
  hearing,
  left: null,
  stats: null,
});

export function sailed(s: AtSea, e: AtSeaEvent | Clocked): AtSea {
  switch (e.type) {
    case 'Race': {
      const next = raced(s.race, e.event);
      return { ...s, race: next.state, effects: next.effects };
    }
    case 'Heard':
      return { ...s, status: e.status, hearing: e.hearing };
    case 'Kept':
      return e.left === s.left && e.stats === s.stats
        ? s
        : { ...s, left: e.left, stats: e.stats };
    default:
      return s;
  }
}

export async function runRace(
  services: Services,
  career: CareerState,
  o: {
    lobbyGone: Promise<void> | null;
    staged?: (setup: MatchSetup) => MatchSetup;
    seen(): readonly string[];
    mark(key: string): void;
    ended(end: {
      result: MatchResult;
      forfeited: boolean;
      settle(): Promise<void>;
    }): void;
  }
): Promise<void> {
  const { stage: s, play, audio, settings } = services,
    { game, input, place } = play;
  const fitted = matchSetup(career, { hands: 'player' }),
    setup = o.staged ? o.staged(fitted) : fitted;
  const placed = await place(setup.match, setup.ships.length);
  const liveries = career.teams.map(teamLivery);
  input.fire(false);

  const layer = uiLayer();
  const stick = createStick(layer);
  const shores = shoresOf(
    s.world.planet,
    s.world.coasts,
    s.world.land.stats.summit
  );
  const globe = createGlobe(shores.coasts, {
    closed: () => send({ type: 'CloseMap' }),
  });
  const seaFacts = createSeaFacts();
  const hudState = (bubble: HudState['bubble']): HudState => ({
    ...game.status(viewport().w, viewport().h),
    ...game.kit(),
    bubble,
  });
  const status: HudState = { ...game.status(), ...game.kit(), bubble: null };
  const sea = hold<AtSea, AtSeaEvent>(
    unsailed(status, {
      scene: game.snapshot(),
      status,
      screen: 'match',
      map: false,
    }),
    sailed,
    (was, now) => {
      if (now.effects !== was.effects) now.effects.forEach(act);
      if (now.left !== was.left && now.left !== null) hud.hand(now.left);
      if (now.stats !== was.stats && now.stats !== null) s.stats(now.stats);
    }
  );
  const race = () => sea.state.race;

  const hud = createHud(layer, shores, {
    heal(slot) {
      input.heal(slot);
      guide.acted('heal');
    },
    gust() {
      send({ type: 'Gust', short: game.kit().gust < GUST_NOTCH });
      input.gust();
      guide.acted('gust');
    },
    fire(down) {
      input.fire(down);
      if (down) guide.acted('fire');
    },
    aim: input.aim,
    map: () => send({ type: 'Map' }),
    pause: () => send({ type: 'Pause', tapped: true }),
  });
  const guide = createGuide({ host: hud.host, mark: o.mark, linger: true });
  fade(hud.root, false, 0);
  hud.wingman(seatHolder(career, YOURS, 'driver')?.portrait ?? null);
  const taken = new AbortController();
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) send({ type: 'Pause', tapped: false });
    },
    { signal: taken.signal }
  );
  const referee = refereeOf(game);
  const after = createAfter({
    watch: () => send({ type: 'Watch' }),
    switch(by) {
      if (race().phase === 'watching') switchShip(referee, by);
    },
    result: () => send({ type: 'Result' }),
  });
  const settling = createSettling();
  const pause = createPause(settingsCalls(settings, audio), {
    resume: () => send({ type: 'Resume', at: now() }),
    replay: () => send({ type: 'Replay', at: now() }),
    forfeit: () => send({ type: 'Forfeit' }),
    settings: () => send({ type: 'Settings' }),
    back: () => send({ type: 'Back' }),
  });
  const veil = createVeil();

  function act(f: RaceEffect) {
    switch (f.type) {
      case 'begin':
        game.start(setup, liveries, placed);
        beginRefereeing(referee);
        hud.watch(false);
        fade(hud.root, true);
        return;
      case 'openPause':
        if (f.tapped) audio.cue('tap');
        input.fire(false);
        if (f.shows) pause.open({ forfeit: f.forfeit });
        return;
      case 'closePause':
        pause.close();
        return;
      case 'showSettings':
        pause.settings();
        return;
      case 'hideSettings':
        pause.back();
        return;
      case 'showMap':
        globe.show(hudState(sea.state.status.bubble));
        return;
      case 'closeMap':
        globe.close();
        return;
      case 'replayGuide':
        guide.replay();
        return;
      case 'forfeitGame':
        game.forfeit();
        return;
      case 'watchLeader':
        watchShips(referee, () => game.leader());
        after.show(true, true);
        return;
      case 'settle':
        after.show(false);
        globe.close();
        fade(hud.root, false);
        settling.show(true);
        return;
      case 'judge': {
        const run = game.race();
        if (run && teamWon(game.result().ships, run.teams, PLAYER))
          audio.cue('salute');
        return;
      }
      case 'sink':
        hud.watch(true);
        globe.close();
        return;
      case 'offer':
        after.show(true);
        return;
      case 'finish': {
        taken.abort();
        after.show(false);
        const result = game.result();
        loaded('race ended', pageHost.now);
        o.ended({
          result,
          forfeited: f.forfeited,
          async settle() {
            if (!f.settling) return;
            settling.settled();
            await wait('settled hold', MOTION.settling.hold);
          },
        });
        return;
      }
    }
  }

  function send(event: RaceEvent) {
    sea.send({ type: 'Race', event });
  }

  const begin = () => send({ type: 'Begin' });
  if (o.lobbyGone) void o.lobbyGone.then(() => veil.cover(begin));
  else begin();

  watch(
    'sea',
    () => ({
      phase: race().phase,
      paused: race().paused,
      steering: game.steering(),
      bubble: sea.state.status.bubble,
      map: race().map,
    }),
    true
  );
  const screenOf = () =>
    seaScreen(race().phase, { offered: race().offered, paused: race().sheet });
  onPressed(layer, () =>
    audio.tap(race().sheet === 'playing' ? screenOf() : 'settings')
  );
  onBeats(layer, (b) => audio.cue(b));

  const settle = (real: number): null => {
    const dt = game.hasten(settleSlice());
    const end = refereed(referee, dt);
    const status = hudState(sea.state.status.bubble);
    sea.send({
      type: 'Heard',
      status,
      hearing: { ...sea.state.hearing, status },
    });
    settling.update(status.storm, status.afloat);
    audio.update(sea.state.hearing, 0, real);
    if (game.done() || end?.over) send({ type: 'Done' });
    return null;
  };

  const next = (real: number): Snapshot | null => {
    const was = race();
    if (was.phase === 'settling') return settle(real);
    if (was.phase === 'over') return null;
    const { paused } = was;
    const k = paceOf(was, now()),
      dt = real * k,
      read = input.read(),
      hands = paused ? IDLE : read;
    const held = game.steering() && !paused ? hands.stick : null;
    stick(held);
    hud.thumbed(!!held?.center);
    if (held) guide.acted('steer');
    edge('sea.steering', game.steering());
    edge('sea.stick', held ? (held.center ? 'thumb' : 'keys') : 'none');
    edge('sea.paused', paused);
    edge('sea.phase', was.phase);
    edge('sea.watched', watchedBy(referee));
    edge('sea.map', was.map);
    game.step(dt, hands);
    const end = refereed(referee, dt);
    if (end) send({ type: 'Ended', end });
    const scene = game.snapshot();
    const reading = hudState(sea.state.status.bubble);
    const current = race();
    const facts = seaFacts(reading, {
      live: current.begun && current.phase === 'sailing',
      rival: game.rival(),
      offered: current.offered,
      watching: current.phase === 'watching',
      refused: current.refused,
      clock: scene.clock,
    });
    guide.hear('sea', linesOf('sea', facts), o.seen(), hud.anchor);
    const status = { ...reading, bubble: guide.showing };
    edge('sea.bubble', status.bubble);
    hud.update(status, scene.sea, scene.own, race().map);
    globe.update(status);
    sea.send({
      type: 'Heard',
      status,
      hearing: { scene, status, screen: screenOf(), map: race().map },
    });
    const kept = settings.get();
    audio.update(
      sea.state.hearing,
      kept.sound * lerp(MOTION.paused.duck, 1, k),
      real
    );
    sea.send({ type: 'Kept', left: kept.leftHanded, stats: kept.stats });
    scene.eye = globe.step(dt, scene.storm) ?? scene.eye;
    return scene;
  };

  s.draw(next, (canvas) => {
    if (globe.waiting) globe.hold(canvas);
    if (veil.waiting) veil.hold(canvas);
  });
}
