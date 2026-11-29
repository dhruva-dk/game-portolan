import { pageHost } from '../ui/base/frames.ts';
import { planetSeed } from '../career/fit.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import type { Edit } from '../career/views/negotiation.ts';
import { negotiationView } from '../career/views/negotiation.ts';
import { lookOf, teamLivery } from '../play/livery-look.ts';
import type { Chart, PlanetMarks } from '../play/chart.ts';
import { previewChart } from '../play/chart-preview.ts';
import { MOTION } from '../ui/base/tokens.ts';
import { fade, uiLayer } from '../ui/base/page.ts';
import type {
  LobbyCalls,
  ScreenArgument,
  ScreenName,
} from '../ui/lobby/calls.ts';
import { loaded } from '../render/load.ts';
import type { Begun } from './launch.ts';
import { lobbyPresent } from './lobby-present.ts';
import { createLobbyStore } from './lobby-store.ts';
import { lobbyPresenters } from './lobby-presenters.ts';
import { createLobbyScreens } from '../ui/lobby/screens.ts';
import { idleLoop } from './idle-loop.ts';
import { planetMarks } from './planet-marks.ts';
import { settingsCalls } from './settings-calls.ts';
import type { Services } from './services.ts';
import { painter } from './repaint.ts';
import type { SaveQueue } from './save.ts';
import { trace } from '../ui/base/trace.ts';
import { createGuide } from '../ui/guide/guide.ts';
import { topOf } from './lobby-frames.ts';
import { hold, type Clocked } from '../ui/base/hold.ts';

export interface Lobbying {
  readonly gone: boolean;
  readonly chart: Chart | null;
  readonly marks: PlanetMarks | null;
  readonly aloft: boolean;
  readonly built: boolean;
  readonly uncovered: boolean;
}

export type LobbyingEvent =
  | { readonly type: 'Left' }
  | { readonly type: 'Charted'; readonly chart: Chart | null }
  | { readonly type: 'Marked'; readonly marks: PlanetMarks }
  | { readonly type: 'Aloft'; readonly on: boolean }
  | { readonly type: 'Built' }
  | { readonly type: 'Uncovered' };

export const unlobbied = (uncovered: boolean): Lobbying => ({
  gone: false,
  chart: null,
  marks: null,
  aloft: false,
  built: false,
  uncovered,
});

export function lobbied(s: Lobbying, e: LobbyingEvent | Clocked): Lobbying {
  switch (e.type) {
    case 'Left':
      return s.gone ? s : { ...s, gone: true };
    case 'Charted':
      return { ...s, chart: e.chart };
    case 'Marked':
      return { ...s, marks: e.marks };
    case 'Aloft':
      return s.aloft === e.on ? s : { ...s, aloft: e.on };
    case 'Built':
      return s.built ? s : { ...s, built: true };
    case 'Uncovered':
      return s.uncovered ? s : { ...s, uncovered: true };
    default:
      return s;
  }
}

type Lobby = {
  open(screen: ScreenName, argument?: ScreenArgument): void;
  state(): CareerState;
  settled: Promise<void>;
  leave(): Promise<void>;
};

export function runLobby(
  services: Services,
  career: CareerState,
  o: {
    queue: SaveQueue;
    racing(state: CareerState): void;
    ready(): Promise<void>;
    started?(begun: Begun): void;
  }
): Lobby {
  const { stage: s, play, audio, settings } = services;
  const { game } = play;
  const repaint = painter(
    (look) => game.paint(look),
    lookOf(teamLivery(career.teams[YOURS]))
  );
  game.wear(teamLivery(career.teams[YOURS]));
  game.arm(career.teams[YOURS].ships[0].gun);
  uiLayer();

  const store = createLobbyStore(
    career,
    o.queue,
    ({ before, outcome, saved }) => {
      const world = store.world();
      if (saved) {
        if (outcome.applied.some((c) => c.type === 'FitGun'))
          game.arm(world.career.teams[YOURS].ships[0].gun);
        if (world.career.phase === 'racing') {
          const racing = world.career;
          void saved.then(() => o.racing(racing));
        }
      }
      if (world !== before) present();
    }
  );
  const { dispatch, world: now } = store;
  const held = hold<Lobbying, LobbyingEvent>(
    unlobbied(now().nav.flow !== null),
    lobbied,
    (was, is) => {
      if (is.chart !== was.chart) redraw();
      if (is.built && !was.built && now().nav.flow?.screen === 'paper')
        paper.ready();
    }
  );

  const pricing = (person: number) => (edit: Edit | null) =>
    negotiationView(now().career, person, edit);

  const calls: LobbyCalls = {
    send: (command) => dispatch({ type: 'Send', command }).refused,
    open(name, argument) {
      dispatch({ type: 'Open', screen: name, argument });
    },
    close: () => dispatch({ type: 'Close' }),
    enlarge: (card) => dispatch({ type: 'Enlarge', card }),
    stop: (stop) => dispatch({ type: 'Stop', stop }),
    replay: () => guide.replay(),
    scene: {
      wear(livery, emblem) {
        repaint(
          lookOf(
            livery === null
              ? teamLivery(now().career.teams[YOURS])
              : {
                  ...livery,
                  emblem: emblem ?? now().career.teams[YOURS].emblem,
                }
          )
        );
      },
      planet: (on) => held.send({ type: 'Aloft', on }),
      jolt(kind) {
        game.jolt(kind);
        if (kind === 'painted')
          repaint(lookOf(teamLivery(now().career.teams[YOURS])), true);
      },
    },
    chart: () => held.state.chart,
    marks: () => held.state.marks,
  };

  const screens = createLobbyScreens(calls, settingsCalls(settings, audio), {
    seed: now().career.seed,
    newCareer: () => dispatch({ type: 'Open', screen: 'newCareer' }),
    forget: () => calls.send({ type: 'ForgetSeen', team: YOURS }),
  });
  const { lobby, planet, paper } = screens;
  const guide = createGuide({
    host: screens.said,
    mark: (key) => calls.send({ type: 'MarkSeen', team: YOURS, id: key }),
  });
  const stages = lobbyPresenters(screens, {
    world: now,
    pricing,
    repaint,
    close: () => calls.close(),
    newCareer: services.newCareer,
    ...(o.started && { started: o.started }),
  });
  const { present, redraw } = lobbyPresent({
    screens,
    stages,
    guide,
    world: now,
    pricing,
    stage: (camera) => game.stage(camera, true),
    built: () => held.state.built,
  });

  present();
  if (now().nav.flow !== null) loaded('result flow', pageHost.now);

  const marked = planetMarks(s, now().career, play.place).then((marks) =>
    held.send({ type: 'Marked', marks })
  );

  void previewChart(planetSeed(now().career)).then((chart) =>
    held.send({ type: 'Charted', chart })
  );

  if (now().nav.flow !== null) void o.ready();
  else
    void s.ready.then(() => {
      held.send({ type: 'Uncovered' });
      return o.ready().then(() => lobby.arrive());
    });
  idleLoop(services, {
    layer: uiLayer(),
    screen: () =>
      topOf(now().nav)?.screen === 'settings' ? 'settings' : 'lobby',
    tapped: () => !held.state.gone,
    cued: () => held.state.uncovered,
    sky: (dt, ground) => (held.state.aloft ? planet.step(dt, ground) : null),
  });

  const settled = Promise.all([marked, s.ready]).then(() =>
    held.send({ type: 'Built' })
  );

  return {
    open: (name, argument) => calls.open(name, argument),
    state: () => now().career,
    settled,
    leave() {
      trace('nav', 'leaving the lobby for the race', now().nav);
      held.send({ type: 'Left' });
      const layer = uiLayer();
      return Promise.all(
        Array.from(layer.children).map(
          (el) =>
            new Promise<void>((done) => {
              if (!(el instanceof HTMLElement)) return done();
              fade(el, false, MOTION.toRace.leave, () => {
                el.remove();
                done();
              });
            })
        )
      ).then(() => undefined);
    },
  };
}
