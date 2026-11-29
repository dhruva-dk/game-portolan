import { planetSeed } from '../career/fit.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import type { Edit } from '../career/views/negotiation.ts';
import { negotiationView } from '../career/views/negotiation.ts';
import { lookOf, teamLivery } from '../play/livery-look.ts';
import type { Chart, PlanetMarks } from '../play/player.ts';
import { createChartPreview } from '../play/chart-preview.ts';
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
import { lobbyPresenters } from './lobby-presenters.ts';
import { createLobbyScreens } from './lobby-screens.ts';
import { idleLoop } from './idle-loop.ts';
import { planetMarks } from './planet-marks.ts';
import { settingsCalls } from './settings-calls.ts';
import type { Services } from './services.ts';
import { painter } from './repaint.ts';
import type { SaveQueue } from './save.ts';
import { careerSummary, changedFields, commandOf } from './career-trace.ts';
import { compact, expose, trace, watch } from '../ui/base/trace.ts';
import { createGuide } from '../ui/guide/guide.ts';
import { navigate, type NavEvent, type Outcome } from './lobby-nav.ts';
import { check } from './lobby-fit.ts';
import { startNav, topOf, type World } from './lobby-frames.ts';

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
  let gone = false;
  const { game } = play;
  const repaint = painter(
    (look) => game.paint(look),
    lookOf(teamLivery(career.teams[YOURS]))
  );
  game.wear(teamLivery(career.teams[YOURS]));
  game.arm(career.teams[YOURS].ships[0].gun);
  uiLayer();

  const { queue } = o;
  let world: World = { career, nav: startNav(career) },
    chart: Chart | null = null,
    marks: PlanetMarks | null = null,
    aloft = false,
    built = false,
    version = 0;

  watch('nav', () => world.nav, true);
  watch('career', () => ({ version, ...careerSummary(world.career) }));

  const pricing = (person: number) => (edit: Edit | null) =>
    negotiationView(world.career, person, edit);

  function dispatch(event: NavEvent): Outcome {
    const before = world;
    const outcome = navigate(world, event);
    world = outcome.world;
    trace('nav', `${eventName(event)} → ${outcome.said}`, {
      ...(event.type === 'Send' && { command: commandOf(event.command) }),
      ...(world.nav !== before.nav && { nav: world.nav }),
    });
    const broken = check(world);
    if (broken.length > 0) trace('nav', 'BROKEN', broken);
    if (world.career !== before.career) {
      version++;
      trace('career', `v${version}`, {
        applied: outcome.applied.map((c) => c.type),
        changed: changedFields(before.career, world.career),
      });
      trace('career', 'yours', careerSummary(world.career));
      const saved = queue.save(before.career, world.career);
      if (outcome.applied.some((c) => c.type === 'FitGun'))
        game.arm(world.career.teams[YOURS].ships[0].gun);
      if (world.career.phase === 'racing') {
        const racing = world.career;
        void saved.then(() => o.racing(racing));
      }
    }
    if (world !== before) present();
    return outcome;
  }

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
              ? teamLivery(world.career.teams[YOURS])
              : {
                  ...livery,
                  emblem: emblem ?? world.career.teams[YOURS].emblem,
                }
          )
        );
      },
      planet(on) {
        aloft = on;
      },
      jolt(kind) {
        game.jolt(kind);
        if (kind === 'painted')
          repaint(lookOf(teamLivery(world.career.teams[YOURS])), true);
      },
    },
    chart: () => chart,
    marks: () => marks,
  };

  const screens = createLobbyScreens(calls, settingsCalls(settings, audio), {
    seed: world.career.seed,
    newCareer: () => dispatch({ type: 'Open', screen: 'newCareer' }),
    forget: () => calls.send({ type: 'ForgetSeen', team: YOURS }),
  });
  const { lobby, planet, paper } = screens;
  const guide = createGuide({
    host: screens.said,
    mark: (key) => calls.send({ type: 'MarkSeen', team: YOURS, id: key }),
  });
  const stages = lobbyPresenters(screens, {
    world: () => world,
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
    world: () => world,
    pricing,
    stage: (camera) => game.stage(camera, true),
    built: () => built,
  });

  expose('redraw', () => redraw());
  expose('career', () => JSON.stringify(world.career));
  present();
  if (world.nav.flow !== null) loaded('result flow');

  const marked = planetMarks(s, world.career, play.place).then((m) => {
    marks = m;
  });

  void createChartPreview()(planetSeed(world.career)).then((c) => {
    chart = c;
    redraw();
  });

  let uncovered = world.nav.flow !== null;
  if (world.nav.flow !== null) void o.ready();
  else
    void s.ready.then(() => {
      uncovered = true;
      return o.ready().then(() => lobby.arrive());
    });
  idleLoop(services, {
    layer: uiLayer(),
    screen: () =>
      topOf(world.nav)?.screen === 'settings' ? 'settings' : 'lobby',
    tapped: () => !gone,
    cued: () => uncovered,
    sky: (dt, ground) => (aloft ? planet.step(dt, ground) : null),
  });

  const settled = Promise.all([marked, s.ready]).then(() => {
    built = true;
    if (world.nav.flow?.screen === 'paper') paper.ready();
  });

  return {
    open: (name, argument) => calls.open(name, argument),
    state: () => world.career,
    settled,
    leave() {
      trace('nav', 'leaving the lobby for the race', world.nav);
      gone = true;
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

const eventName = (event: NavEvent) =>
  event.type === 'Open'
    ? `Open ${event.screen}${event.argument ? ` ${compact(event.argument)}` : ''}`
    : event.type === 'Send'
      ? `Send ${event.command.type}`
      : event.type === 'Enlarge'
        ? `Enlarge ${event.card}`
        : event.type;
