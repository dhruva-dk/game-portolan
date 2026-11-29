import { stopwatch } from '../stopwatch.ts';
import { pageHost, settleSlice } from '../../src/ui/base/frames.ts';
import type { Hearing } from '../../src/audio/listen.ts';
import { createGame, type Game } from '../../src/play/game.ts';
import { IDLE } from '../../src/play/thumbs.ts';
import type { Line } from '../../src/career/guide.ts';
import { lineOf } from '../career/lines.ts';
import { createSeaFacts } from '../../src/app/race-guide-facts.ts';
import { createGuide } from '../../src/ui/guide/guide.ts';
import {
  refereeOf,
  refereed,
  switchShip,
  type Referee,
  watchShips,
  watchedBy,
} from '../../src/play/referee.ts';
import { watersOf } from '../../src/play/depths-client.ts';
import { loaded } from '../../src/render/load.ts';
import type { Snapshot } from '../../src/render/snapshot.ts';
import { shoresOf } from '../../src/ui/globe/coasts.ts';
import { createGlobe } from '../../src/ui/globe/globe.ts';
import { MOTION } from '../../src/ui/base/tokens.ts';
import { onBeats } from '../../src/ui/base/beats.ts';
import { now } from '../../src/ui/base/clock.ts';
import { onPressed } from '../../src/ui/base/touch.ts';
import { fade, uiLayer, viewport } from '../../src/ui/base/page.ts';
import { PLAYER } from '../../src/sim/match.ts';
import { createAfter } from '../../src/ui/sea/sunk-menu.ts';
import { createHud, type HudState } from '../../src/ui/sea/hud.ts';
import { createInput } from '../../src/ui/sea/input.ts';
import { createPause } from '../../src/ui/sea/pause.ts';
import { createSettling } from '../../src/ui/sea/fast-forward.ts';
import { createStick } from '../../src/ui/sea/stick.ts';
import { lerp } from '../../src/math/scalar.ts';
import { seaScreen, teamWon } from '../../src/app/race-phase.ts';
import {
  paceOf,
  raced,
  startRace,
  type RaceEffect,
  type RaceEvent,
  type RaceScreen,
} from '../../src/app/race-screen.ts';
import { IDLE_SHIP } from '../../src/app/idle-ship.ts';
import { settingsCalls } from '../../src/app/settings-calls.ts';
import { edge } from '../../src/ui/base/trace.ts';
import type { Sea } from './plan.ts';
import {
  heldParts,
  worn,
  type DebugDamage,
  type Held,
  type HeldParts,
} from '../play/debug.ts';

export interface Played {
  game: Game;
  held: Held;
  referee: Referee;
  go(to: 'match' | 'sunk' | 'spectate' | 'over'): void;
  map(): void;
  pause(): void;
  hand(left: boolean): void;
  wingman(seed: number | null): void;
  say(id: string): void;
  next(dt: number): Snapshot;
  drawn(canvas: HTMLCanvasElement): void;
  wear(damage: DebugDamage | null): void;
}

export async function seaParts(s: Sea['stage']): Promise<HeldParts> {
  const measuring = stopwatch();
  const { waters } = await watersOf(s.world.seed, s.world.land);
  console.info(`water sounded in ${measuring.took().toFixed(0)} ms`);
  loaded('sounded', pageHost.now);
  return heldParts(s.world, s.anchors, waters, s.start, IDLE_SHIP);
}

interface Kept {
  forced: boolean | null;
  left: boolean | null;
  stats: boolean | null;
  covered: boolean;
  said: Line[];
  seen: readonly string[];
  state: RaceScreen;
  damage: DebugDamage | null;
}

function forcing(k: Kept, on: boolean): void {
  k.forced = on;
}

function marked(k: Kept, key: string): void {
  k.seen = [...k.seen, key];
}

function covering(k: Kept): void {
  k.covered = true;
}

function moved(k: Kept, state: RaceScreen): void {
  k.state = state;
}

function saying(k: Kept, said: Line[]): void {
  k.said = said;
}

function wearing(k: Kept, damage: DebugDamage | null): void {
  k.damage = damage;
}

function handed(k: Kept, lefty: boolean): boolean {
  if (lefty === k.left) return false;
  k.left = lefty;
  return true;
}

function counted(k: Kept, on: boolean): boolean {
  if (on === k.stats) return false;
  k.stats = on;
  return true;
}

function heardAt(
  h: Hearing,
  scene: Snapshot,
  screen: Hearing['screen'],
  map: boolean
): void {
  h.scene = scene;
  h.screen = screen;
  h.map = map;
}

export function bench(
  { stage: s, audio, settings }: Sea,
  parts: HeldParts
): Played {
  const game = createGame(s.world, parts, s.start, IDLE_SHIP);
  const referee = refereeOf(game);
  const k: Kept = {
    forced: null,
    left: null,
    stats: null,
    covered: false,
    said: [],
    seen: [],
    state: startRace(),
    damage: null,
  };
  const input = createInput(
    s.canvas,
    () => game.steering(),
    () => ({
      leftHanded: k.forced ?? settings.get().leftHanded,
      sensitivity: settings.get().sensitivity,
    })
  );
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
  const status: HudState = Object.assign(
    { bubble: null },
    game.status(),
    game.kit()
  );
  const hudState = (): HudState =>
    Object.assign(status, game.status(viewport().w, viewport().h), game.kit(), {
      bubble: guide.showing,
    });
  const map = () => send({ type: 'Map' });
  const seaFacts = createSeaFacts();
  const hud = createHud(layer, shores, {
    heal: input.heal,
    gust: input.gust,
    fire: input.fire,
    aim: input.aim,
    map,
    pause: () => send({ type: 'Pause', tapped: true }),
  });
  const guide = createGuide({
    host: hud.host,
    mark(key) {
      marked(k, key);
      if (k.state.phase === 'sailing') after.show(false);
    },
  });
  const after = createAfter({
    watch: () => send({ type: 'Watch' }),
    switch(by) {
      if (k.state.phase === 'watching') switchShip(referee, by);
    },
    result: () => send({ type: 'Result' }),
  });
  const settling = createSettling();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) send({ type: 'Pause', tapped: false });
  });
  const pause = createPause(settingsCalls(settings, audio), {
    resume: () => send({ type: 'Resume', at: now() }),
    replay: () => send({ type: 'Replay', at: now() }),
    forfeit: () => send({ type: 'Forfeit' }),
    settings: () => send({ type: 'Settings' }),
    back: () => send({ type: 'Back' }),
  });

  function act(f: RaceEffect) {
    switch (f.type) {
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
        globe.show(hudState());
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
        watchShips(referee);
        after.show(true, true);
        return;
      case 'settle':
        covering(k);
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
      case 'finish':
        if (f.settling) settling.settled();
        return;
      case 'begin':
        return;
    }
  }

  function send(e: RaceEvent) {
    const next = raced(k.state, e);
    moved(k, next.state);
    next.effects.forEach(act);
  }

  const screenOf = () =>
    seaScreen(k.state.phase, {
      offered: k.state.offered,
      paused: k.state.sheet,
    });
  onPressed(layer, () =>
    audio.tap(k.state.sheet === 'playing' ? screenOf() : 'settings')
  );
  onBeats(layer, (b) => audio.cue(b));
  const hearing: Hearing = {
    scene: game.snapshot(),
    status,
    screen: 'match',
    map: false,
  };
  void s.ready.then(() => loaded('title', pageHost.now));
  loaded('play', pageHost.now);

  const settle = (real: number): Snapshot => {
    const dt = game.hasten(settleSlice());
    const end = refereed(referee, dt);
    const shown = hudState();
    settling.update(shown.storm, shown.afloat);
    audio.update(hearing, 0, real);
    if (game.done() || end?.over) send({ type: 'Done' });
    return worn(game.snapshot(), k.damage);
  };

  return {
    game,
    held: parts,
    referee,
    map,
    pause: () => send({ type: 'Pause', tapped: false }),
    hand: (on: boolean) => forcing(k, on),
    wingman: (seed: number | null) => hud.wingman(seed),
    say(id: string) {
      const line = lineOf(
        'sea',
        id,
        seaFacts(hudState(), {
          live: true,
          rival: game.rival(),
          offered: k.state.offered,
          watching: k.state.phase === 'watching',
          refused: false,
          clock: game.snapshot().clock,
        })
      );
      saying(k, line ? [{ ...line, closes: null }] : []);
      after.show(id === 'sunk');
    },
    go(to: 'match' | 'sunk' | 'spectate' | 'over') {
      hud.watch(to !== 'match');
      fade(hud.root, to !== 'over');
      if (to === 'match') return;
      if (to === 'over') {
        moved(k, { ...k.state, offered: true, phase: 'over' });
        covering(k);
        settling.show(true);
        const shown = hudState();
        settling.update(shown.storm, shown.afloat);
        settling.settled();
        return;
      }
      moved(k, {
        ...k.state,
        offered: true,
        phase: to === 'sunk' ? 'sunk' : 'watching',
      });
      if (to === 'spectate') watchShips(referee);
      after.show(true, to === 'spectate');
    },
    next(real: number): Snapshot {
      const { state } = k;
      if (state.phase === 'settling') return settle(real);
      const { paused } = state;
      const pace = paceOf(state, now()),
        dt = real * pace,
        read = input.read(),
        hands = paused ? IDLE : read;
      const held = game.steering() && !paused ? hands.stick : null;
      stick(held);
      hud.thumbed(!!held?.center);
      edge('sea.steering', game.steering());
      edge('sea.stick', held ? (held.center ? 'thumb' : 'keys') : 'none');
      edge('sea.paused', paused);
      edge('sea.phase', state.phase);
      edge('sea.watched', watchedBy(referee));
      edge('sea.map', state.map);
      if (game.steering() && (hands.stick || hands.look.held))
        parts.steer(null);
      game.step(dt, hands);
      const end = refereed(referee, dt);
      if (end) send({ type: 'Ended', end });
      const scene = worn(game.snapshot(), k.damage);
      if (!k.covered) {
        guide.hear('sea', k.said, k.seen, hud.anchor);
        hud.update(hudState(), scene.sea, scene.own, k.state.map);
        globe.update(status);
      }
      heardAt(hearing, scene, screenOf(), k.state.map);
      const kept = settings.get();
      audio.update(
        hearing,
        kept.sound * lerp(MOTION.paused.duck, 1, pace),
        real
      );
      const lefty = k.forced ?? kept.leftHanded;
      if (handed(k, lefty)) {
        hud.hand(lefty);
        document.getElementById('meter')?.classList.toggle('right', lefty);
      }
      if (counted(k, kept.stats)) s.stats(kept.stats);
      scene.eye = globe.step(dt, scene.storm) ?? scene.eye;
      return scene;
    },
    drawn(canvas) {
      if (globe.waiting) globe.hold(canvas);
    },
    wear: (w: DebugDamage | null) => wearing(k, w),
  };
}
