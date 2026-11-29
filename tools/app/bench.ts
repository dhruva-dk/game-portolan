import { budget } from '../../src/app/frames.ts';
import { createAudio } from '../../src/audio/audio.ts';
import type { Hearing } from '../../src/audio/listen.ts';
import { createGame } from '../../src/play/game.ts';
import { IDLE, type End } from '../../src/play/player.ts';
import { lineOf, type Line } from '../../src/career/guide.ts';
import { createSeaFacts } from '../../src/app/race-guide-facts.ts';
import { createGuide } from '../../src/ui/guide/guide.ts';
import { createReferee } from '../../src/play/referee.ts';
import { watersOf } from '../../src/play/depths-client.ts';
import { loaded } from '../../src/render/load.ts';
import type { Snapshot } from '../../src/render/snapshot.ts';
import { shoresOf } from '../../src/ui/globe/coasts.ts';
import { createGlobe } from '../../src/ui/globe/globe.ts';
import { MOTION } from '../../src/ui/base/tokens.ts';
import { onBeats } from '../../src/ui/base/beats.ts';
import { onPressed } from '../../src/ui/base/touch.ts';
import { fade, uiLayer, view } from '../../src/ui/base/page.ts';
import { PLAYER } from '../../src/sim/match.ts';
import { createAfter } from '../../src/ui/sea/sunk-menu.ts';
import { createHud, type HudState } from '../../src/ui/sea/hud.ts';
import { createInput } from '../../src/ui/sea/input.ts';
import { createPause } from '../../src/ui/sea/pause.ts';
import { createSettling } from '../../src/ui/sea/fast-forward.ts';
import { createStick } from '../../src/ui/sea/stick.ts';
import { clamp, lerp } from '../../src/math/scalar.ts';
import type { Played, Stage } from './debug.ts';
import {
  pausable,
  seaScreen,
  teamWon,
  type SeaPhase,
} from '../../src/app/race-phase.ts';
import {
  deviceStore,
  keepSettings,
  keptSettings,
} from '../../src/app/settings-store.ts';
import { MOORED_SHIP } from '../../src/app/moored-ship.ts';
import { raceSetup } from './race-setup.ts';
import { SETTLE } from '../../src/app/race.ts';
import { edge } from '../../src/ui/base/trace.ts';

export async function bench(s: Stage): Promise<Played> {
  const sounding = performance.now();
  const { waters } = await watersOf(s.world.seed, s.world.land);
  console.info(
    `water sounded in ${(performance.now() - sounding).toFixed(0)} ms`
  );
  loaded('sounded');
  const race = raceSetup(s.name, s.world.seed, undefined, s.gun);
  const game = createGame(s.world, s.anchors, waters, s.start, MOORED_SHIP);
  const referee = createReferee(game);
  const device = deviceStore();
  let settings = keptSettings(device),
    forced: boolean | null = null,
    left: boolean | null = null,
    stats: boolean | null = null;
  const input = createInput(
    s.canvas,
    () => game.steering(),
    () => ({
      leftHanded: forced ?? settings.leftHanded,
      sensitivity: settings.sensitivity,
    })
  );
  const layer = uiLayer();
  const stick = createStick(layer);
  const shores = shoresOf(
    s.world.planet,
    s.world.coasts,
    s.world.land.stats.summit
  );
  const globe = createGlobe(shores.coasts);
  let said: Line[] = [],
    seen: readonly string[] = [],
    phase: SeaPhase = 'sailing',
    judged = false,
    paused = false,
    released = -Infinity,
    offered = false;
  const status: HudState = Object.assign(
    { bubble: null },
    game.status(),
    game.kit()
  );
  const hudState = (): HudState =>
    Object.assign(status, game.status(view.w, view.h), game.kit(), {
      bubble: guide.showing,
    });
  const map = () => globe.show(hudState());
  const seaFacts = createSeaFacts();
  const pauseMatch = () => {
    if (paused || !pausable(phase)) return;
    paused = true;
    input.fire(false);
    pause.open({ forfeit: phase === 'sailing' });
  };
  const hud = createHud(layer, shores, {
    heal: input.heal,
    gust: input.gust,
    fire: input.fire,
    aim: input.aim,
    map,
    pause() {
      if (!paused && pausable(phase)) audio.cue('tap');
      pauseMatch();
    },
  });
  const guide = createGuide({
    host: hud.host,
    mark(key) {
      seen = [...seen, key];
      if (phase === 'sailing') after.show(false);
    },
  });
  const after = createAfter({
    watch() {
      if (phase !== 'sunk') return;
      phase = 'watching';
      referee.watch();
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
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseMatch();
  });
  const audio = createAudio(s.world.planet.height);
  audio.level(settings.sound);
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
        game.forfeit();
      },
    }
  );
  const ended = (end: End) => {
    if (!judged && (end.how === 'won' || end.over)) {
      judged = true;
      const race = game.race();
      if (race && teamWon(game.result().ships, race.teams, PLAYER))
        audio.cue('salute');
    }
    if (phase === 'sailing' && end.how !== 'won') {
      phase = 'sunk';
      paused = false;
      hud.watch(true);
      globe.close();
    }
    if (phase === 'sunk' && end.settled && !offered) {
      offered = true;
      after.show(true);
    }
  };
  const pace = () =>
    paused ? 0 : clamp((performance.now() - released) / MOTION.paused.release);
  const screenOf = () => seaScreen(phase, { offered, paused: pause.state });
  onPressed(layer, () =>
    audio.tap(pause.state === 'playing' ? screenOf() : 'settings')
  );
  onBeats(layer, (b) => audio.cue(b));
  const hearing: Hearing = {
    scene: game.snapshot(),
    status,
    screen: 'match',
    map: false,
  };
  void s.ready.then(() => loaded('title'));
  loaded('play');

  const settle = (real: number): Snapshot => {
    const dt = game.hasten(budget(SETTLE.slice));
    const end = referee.update(dt);
    const now = hudState();
    settling.update(now.storm, now.afloat);
    audio.update(hearing, 0, real);
    if (game.done() || end?.over) {
      phase = 'over';
      settling.settled();
    }
    return game.snapshot();
  };

  return {
    game,
    referee,
    race,
    map,
    pause: pauseMatch,
    hand: (on: boolean) => (forced = on),
    wingman: (seed: number | null) => hud.wingman(seed),
    say(id: string) {
      const line = lineOf(
        'sea',
        id,
        seaFacts(hudState(), {
          live: true,
          rival: game.rival(),
          offered,
          watching: phase === 'watching',
          refused: false,
          clock: game.snapshot().clock,
        })
      );
      said = line ? [{ ...line, closes: null }] : [];
      after.show(id === 'sunk');
    },
    go(to: 'match' | 'sunk' | 'spectate' | 'over') {
      hud.watch(to !== 'match');
      fade(hud.root, to !== 'over');
      if (to === 'match') return;
      offered = true;
      if (to === 'over') {
        phase = 'over';
        settling.show(true);
        const now = hudState();
        settling.update(now.storm, now.afloat);
        settling.settled();
        return;
      }
      phase = to === 'sunk' ? 'sunk' : 'watching';
      if (to === 'spectate') referee.watch();
      after.show(true, to === 'spectate');
    },
    next(real: number): Snapshot {
      if (phase === 'settling') return settle(real);
      const k = pace(),
        dt = real * k,
        read = input.read(),
        hands = paused ? IDLE : read;
      const held = game.steering() && !paused ? hands.stick : null;
      stick(held);
      hud.thumbed(!!held?.center);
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
      if (phase !== 'over') {
        guide.hear('sea', said, seen, hud.anchor);
        hud.update(hudState(), scene.sea, scene.own, globe.open);
        globe.update(status);
      }
      hearing.scene = scene;
      hearing.screen = screenOf();
      hearing.map = globe.open;
      audio.update(
        hearing,
        settings.sound * lerp(MOTION.paused.duck, 1, k),
        real
      );
      const lefty = forced ?? settings.leftHanded;
      if (lefty !== left) {
        hud.hand((left = lefty));
        document.getElementById('meter')?.classList.toggle('right', lefty);
      }
      if (settings.stats !== stats) s.stats((stats = settings.stats));
      scene.eye = globe.step(dt, scene.storm) ?? scene.eye;
      return scene;
    },
    drawn(canvas) {
      if (globe.waiting) globe.hold(canvas);
    },
  };
}
