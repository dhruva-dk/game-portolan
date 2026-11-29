import { budget } from './frames.ts';
import type { Hearing } from '../audio/listen.ts';
import { matchSetup } from '../career/fit.ts';
import { seatHolder } from '../career/lookup.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import { dressOf } from '../play/livery-look.ts';
import { linesOf } from '../career/guide.ts';
import { GUST_NOTCH, IDLE, type End } from '../play/player.ts';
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
import { onPressed } from '../ui/base/touch.ts';
import { fade, uiLayer, view } from '../ui/base/page.ts';
import { createVeil } from '../ui/widgets/veil.ts';
import { createAfter } from '../ui/sea/sunk-menu.ts';
import { createHud, type HudState } from '../ui/sea/hud.ts';
import { createPause } from '../ui/sea/pause.ts';
import { createSettling } from '../ui/sea/fast-forward.ts';
import { createStick } from '../ui/sea/stick.ts';
import { clamp, lerp } from '../math/scalar.ts';
import type { Crew } from './lobby.ts';
import type { Stage } from './stage.ts';
import { pausable, seaScreen, teamWon, type SeaPhase } from './race-phase.ts';
import { deviceStore, keepSettings, keptSettings } from './settings-store.ts';
import { edge, watch } from '../ui/base/trace.ts';
import { createGuide } from '../ui/guide/guide.ts';

export const SETTLE = { slice: 12 } as const;

type Voyage = {
  next(real: number): Snapshot | null;
  drawn(canvas: HTMLCanvasElement): void;
};

export async function voyage(
  s: Stage,
  crew: Crew,
  career: CareerState,
  o: {
    casting: boolean;
    staged?: (setup: MatchSetup) => MatchSetup;
    seen(key: string): readonly string[];
    ended(end: {
      result: MatchResult;
      forfeited: boolean;
      settle(): Promise<void>;
    }): void;
  }
): Promise<Voyage> {
  const { game, input, audio, berth } = crew;
  const fitted = matchSetup(career, { hands: 'player' }),
    setup = o.staged ? o.staged(fitted) : fitted;
  const berthed = await berth(setup.match, setup.ships.length);
  const liveries = career.teams.map(dressOf);
  const device = deviceStore();
  let settings = keptSettings(device);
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
  let phase: SeaPhase = 'sailing',
    paused = false,
    released = -Infinity,
    offered = false,
    judged = false,
    forfeited = false,
    begun = false,
    refused = false,
    left: boolean | null = null,
    stats: boolean | null = null;

  const pauseMatch = () => {
    if (paused || !pausable(phase)) return;
    paused = true;
    input.fire(false);
    pause.open({ forfeit: phase === 'sailing' });
  };
  const hud = createHud(layer, shores, {
    heal(slot) {
      input.heal(slot);
      guide.acted('heal');
    },
    gust() {
      refused ||= game.kit().gust < GUST_NOTCH;
      input.gust();
      guide.acted('gust');
    },
    fire(down) {
      input.fire(down);
      if (down) guide.acted('fire');
    },
    aim: input.aim,
    map: () => globe.show(hudState()),
    pause() {
      if (!paused && pausable(phase)) audio.cue('tap');
      pauseMatch();
    },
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
    if (document.hidden) pauseMatch();
  });
  const referee = createReferee(game);
  const after = createAfter({
    watch() {
      if (phase !== 'sunk') return;
      phase = 'watching';
      referee.watch(() => game.leader());
      after.show(true, true);
    },
    switch(by) {
      if (phase === 'watching') referee.switch(by);
    },
    result() {
      if (phase !== 'sunk' && phase !== 'watching') return;
      phase = 'settling';
      after.show(false);
      globe.close();
      fade(hud.root, false);
      settling.show(true);
    },
  });
  const settling = createSettling();
  const pause = createPause(
    {
      get: () => settings,
      set(next) {
        settings = { ...settings, ...next };
        keepSettings(device, settings);
      },
      heard(id) {
        if (id === 'sound') audio.sample();
      },
    },
    {
      resume() {
        paused = false;
        released = performance.now();
      },
      replay() {
        paused = false;
        released = performance.now();
        guide.replay();
      },
      forfeit() {
        paused = false;
        released = -Infinity;
        forfeited = true;
        game.forfeit();
      },
    }
  );
  const veil = createVeil();

  const begin = () => {
    game.start(setup, liveries, berthed);
    referee.begin();
    begun = true;
    hud.watch(false);
    fade(hud.root, true);
  };
  if (o.casting)
    window.setTimeout(() => veil.cover(begin), MOTION.casting.leave);
  else begin();

  const finish = () => {
    if (phase === 'over') return;
    const was = phase;
    phase = 'over';
    after.show(false);
    const result = game.result();
    loaded('race ended');
    o.ended({
      result,
      forfeited,
      async settle() {
        if (was === 'settling') {
          settling.settled();
          await new Promise((go) =>
            window.setTimeout(go, MOTION.settling.hold)
          );
        }
      },
    });
  };

  const ended = (end: End) => {
    if (!judged && (end.how === 'won' || end.over)) {
      judged = true;
      const race = game.race();
      if (race && teamWon(game.result().ships, race.teams, PLAYER))
        audio.cue('salute');
    }
    if (phase === 'over' || phase === 'settling') return;
    if (end.how === 'won') {
      if (end.settled) finish();
      return;
    }
    if (phase === 'sailing') {
      phase = 'sunk';
      paused = false;
      hud.watch(true);
      globe.close();
    }
    if (end.over) {
      finish();
      return;
    }
    if (end.settled && !offered) {
      offered = true;
      after.show(true);
    }
  };

  watch(
    'sea',
    () => ({
      phase,
      paused,
      steering: game.steering(),
      bubble: status.bubble,
      map: globe.open,
    }),
    true
  );
  const pace = () =>
    paused ? 0 : clamp((performance.now() - released) / MOTION.paused.release);
  const hearing: Hearing = {
    scene: game.snapshot(),
    status,
    screen: 'match',
    map: false,
  };
  const screenOf = () => seaScreen(phase, { offered, paused: pause.state });
  onPressed(layer, () =>
    audio.tap(pause.state === 'playing' ? screenOf() : 'settings')
  );
  onBeats(layer, (b) => audio.cue(b));

  const settle = (real: number): null => {
    const dt = game.hasten(budget(SETTLE.slice));
    const end = referee.update(dt);
    const now = hudState();
    settling.update(now.storm, now.afloat);
    audio.update(hearing, 0, real);
    if (game.done() || end?.over) finish();
    return null;
  };

  return {
    next(real: number): Snapshot | null {
      if (phase === 'settling') return settle(real);
      if (phase === 'over') return null;
      const k = pace(),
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
      edge('sea.phase', phase);
      edge('sea.watched', referee.watched());
      edge('sea.map', globe.open);
      game.step(dt, hands);
      const end = referee.update(dt);
      if (end) ended(end);
      const scene = game.snapshot();
      const now = hudState();
      const facts = seaFacts(now, {
        live: begun && phase === 'sailing',
        rival: game.rival(),
        offered,
        watching: phase === 'watching',
        refused,
        clock: scene.clock,
      });
      guide.hear('sea', linesOf('sea', facts), seen, hud.anchor);
      now.bubble = guide.showing;
      edge('sea.bubble', now.bubble);
      hud.update(now, scene.sea, scene.own, globe.open);
      globe.update(status);
      hearing.scene = scene;
      hearing.screen = screenOf();
      hearing.map = globe.open;
      audio.update(
        hearing,
        settings.sound * lerp(MOTION.paused.duck, 1, k),
        real
      );
      if (settings.leftHanded !== left) hud.hand((left = settings.leftHanded));
      if (settings.stats !== stats) s.stats((stats = settings.stats));
      scene.eye = globe.step(dt, scene.storm) ?? scene.eye;
      return scene;
    },
    drawn(canvas) {
      if (globe.waiting) globe.hold(canvas);
      if (veil.waiting) veil.hold(canvas);
    },
  };
}
