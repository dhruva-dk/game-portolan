import { budget } from './frames.ts';
import type { Hearing } from '../audio/listen.ts';
import { matchSetup } from '../career/fit.ts';
import { seatHolder } from '../career/lookup.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import { dressOf } from '../play/livery-look.ts';
import { linesOf } from '../career/guide.ts';
import { GUST_NOTCH, IDLE } from '../play/player.ts';
import { createSeaFacts } from './race-guide-facts.ts';
import { createReferee } from '../play/referee.ts';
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
import { wait } from '../ui/base/timers.ts';
import { onPressed } from '../ui/base/touch.ts';
import { fade, uiLayer, view } from '../ui/base/page.ts';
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
  type RaceEvent,
} from './race-screen.ts';
import type { Services } from './services.ts';
import { edge, watch } from '../ui/base/trace.ts';
import { createGuide } from '../ui/guide/guide.ts';

export const SETTLE = { slice: 12 } as const;

export async function runRace(
  services: Services,
  career: CareerState,
  o: {
    lobbyGone: Promise<void> | null;
    staged?: (setup: MatchSetup) => MatchSetup;
    seen(key: string): readonly string[];
    ended(end: {
      result: MatchResult;
      forfeited: boolean;
      settle(): Promise<void>;
    }): void;
  }
): Promise<void> {
  const { stage: s, moored, audio, settings } = services,
    { game, input, berth } = moored;
  const fitted = matchSetup(career, { hands: 'player' }),
    setup = o.staged ? o.staged(fitted) : fitted;
  const berthed = await berth(setup.match, setup.ships.length);
  const liveries = career.teams.map(dressOf);
  input.fire(false);

  const layer = uiLayer();
  const stick = createStick(layer);
  const shores = shoresOf(
    s.world.planet,
    s.world.coasts,
    s.world.land.stats.summit
  );
  const globe = createGlobe(shores.coasts);
  const seaFacts = createSeaFacts();
  let seen: readonly string[] = career.seen;
  const status: HudState = Object.assign(
    { bubble: null },
    game.status(),
    game.kit()
  );
  const hudState = (): HudState =>
    Object.assign(status, game.status(view.w, view.h), game.kit());
  let race = startRace(),
    left: boolean | null = null,
    stats: boolean | null = null;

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
    map: () => globe.show(hudState()),
    pause: () => send({ type: 'Pause', tapped: true }),
  });
  const guide = createGuide({
    host: hud.host,
    mark(key) {
      seen = o.seen(key);
    },
    linger: true,
  });
  fade(hud.root, false, 0);
  hud.wingman(seatHolder(career, YOURS, 'driver')?.portrait ?? null);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) send({ type: 'Pause', tapped: false });
  });
  const referee = createReferee(game);
  const after = createAfter({
    watch: () => send({ type: 'Watch' }),
    switch(by) {
      if (race.phase === 'watching') referee.switch(by);
    },
    result: () => send({ type: 'Result' }),
  });
  const settling = createSettling();
  const pause = createPause(
    {
      get: settings.get,
      set: settings.set,
      heard(id) {
        if (id === 'sound') audio.sample();
      },
    },
    {
      resume: () => send({ type: 'Resume', at: now() }),
      replay: () => send({ type: 'Replay', at: now() }),
      forfeit: () => send({ type: 'Forfeit' }),
    }
  );
  const veil = createVeil();

  function act(f: RaceEffect) {
    switch (f.type) {
      case 'begin':
        game.start(setup, liveries, berthed);
        referee.begin();
        hud.watch(false);
        fade(hud.root, true);
        return;
      case 'openPause':
        if (f.tapped) audio.cue('tap');
        input.fire(false);
        pause.open({ forfeit: f.forfeit });
        return;
      case 'replayGuide':
        guide.replay();
        return;
      case 'forfeitGame':
        game.forfeit();
        return;
      case 'watchLeader':
        referee.watch(() => game.leader());
        after.show(true, true);
        return;
      case 'settle':
        after.show(false);
        globe.close();
        fade(hud.root, false);
        settling.show(true);
        return;
      case 'judge': {
        const sailed = game.race();
        if (sailed && teamWon(game.result().ships, sailed.teams, PLAYER))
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
        after.show(false);
        const result = game.result();
        loaded('race ended');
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

  function send(e: RaceEvent) {
    const next = raced(race, e);
    race = next.state;
    next.effects.forEach(act);
  }

  const begin = () => send({ type: 'Begin' });
  if (o.lobbyGone) void o.lobbyGone.then(() => veil.cover(begin));
  else begin();

  watch(
    'sea',
    () => ({
      phase: race.phase,
      paused: race.paused,
      steering: game.steering(),
      bubble: status.bubble,
      map: globe.open,
    }),
    true
  );
  const hearing: Hearing = {
    scene: game.snapshot(),
    status,
    screen: 'match',
    map: false,
  };
  const screenOf = () =>
    seaScreen(race.phase, { offered: race.offered, paused: pause.state });
  onPressed(layer, () =>
    audio.tap(pause.state === 'playing' ? screenOf() : 'settings')
  );
  onBeats(layer, (b) => audio.cue(b));

  const settle = (real: number): null => {
    const dt = game.hasten(budget(SETTLE.slice));
    const end = referee.update(dt);
    const shown = hudState();
    settling.update(shown.storm, shown.afloat);
    audio.update(hearing, 0, real);
    if (game.done() || end?.over) send({ type: 'Done' });
    return null;
  };

  const next = (real: number): Snapshot | null => {
    if (race.phase === 'settling') return settle(real);
    if (race.phase === 'over') return null;
    const { paused } = race;
    const k = paceOf(race, now()),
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
    edge('sea.phase', race.phase);
    edge('sea.watched', referee.watched());
    edge('sea.map', globe.open);
    game.step(dt, hands);
    const end = referee.update(dt);
    if (end) send({ type: 'Ended', end });
    const scene = game.snapshot();
    const shown = hudState();
    const facts = seaFacts(shown, {
      live: race.begun && race.phase === 'sailing',
      rival: game.rival(),
      offered: race.offered,
      watching: race.phase === 'watching',
      refused: race.refused,
      clock: scene.clock,
    });
    guide.hear('sea', linesOf('sea', facts), seen, hud.anchor);
    shown.bubble = guide.showing;
    edge('sea.bubble', shown.bubble);
    hud.update(shown, scene.sea, scene.own, globe.open);
    globe.update(status);
    hearing.scene = scene;
    hearing.screen = screenOf();
    hearing.map = globe.open;
    const kept = settings.get();
    audio.update(hearing, kept.sound * lerp(MOTION.paused.duck, 1, k), real);
    if (kept.leftHanded !== left) hud.hand((left = kept.leftHanded));
    if (kept.stats !== stats) s.stats((stats = kept.stats));
    scene.eye = globe.step(dt, scene.storm) ?? scene.eye;
    return scene;
  };

  s.draw(next, (canvas) => {
    if (globe.waiting) globe.hold(canvas);
    if (veil.waiting) veil.hold(canvas);
  });
}
