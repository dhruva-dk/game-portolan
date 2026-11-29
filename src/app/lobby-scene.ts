import { planetSeed } from '../career/fit.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import type { Edit } from '../career/views/negotiation.ts';
import { negotiationView } from '../career/views/negotiation.ts';
import { teamSheetView } from '../career/views/opponents.ts';
import { paperView } from '../career/views/paper.ts';
import { offseasonPages } from '../career/views/offseason.ts';
import { moneyView, resultView } from '../career/views/result.ts';
import { dressOf, lookOf } from '../play/livery-look.ts';
import { PARTS } from '../play/lobby-camera.ts';
import { ASIDE, BESIDE, LIFTED } from './framings.ts';
import type { Chart, PlanetMarks } from '../play/player.ts';
import { surveyor } from '../play/chart-preview.ts';
import { rise } from '../ui/widgets/sheet.ts';
import { MOTION } from '../ui/base/tokens.ts';
import { fade, uiLayer } from '../ui/base/page.ts';
import type {
  LobbyPort,
  ScreenArgument,
  ScreenName,
} from '../ui/lobby/port.ts';
import { loaded } from '../render/load.ts';
import type { Founded } from './launch.ts';
import { drawLobby } from './lobby-draw.ts';
import { lobbyPresenters } from './lobby-presenters.ts';
import { createLobbyScreens } from './lobby-screens.ts';
import { mooredLoop } from './moored-loop.ts';
import { planetMarks } from './planet-marks.ts';
import { settingsPort } from './settings-port.ts';
import type { Services } from './services.ts';
import { painter } from './repaint.ts';
import type { SaveQueue } from './save.ts';
import { careerSummary, changedFields, commandOf } from './career-trace.ts';
import { compact, expose, trace, watch } from '../ui/base/trace.ts';
import { createGuide } from '../ui/guide/guide.ts';
import {
  check,
  framing,
  navigate,
  startNav,
  topOf,
  type Flow,
  type Frame,
  type NavEvent,
  type Outcome,
  type World,
} from './lobby-nav.ts';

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
    sailed(state: CareerState): void;
    ready(): Promise<void>;
    founded?(founded: Founded): void;
  }
): Lobby {
  const { stage: s, moored, audio, settings } = services;
  let gone = false;
  const { game } = moored;
  const repaint = painter(
    (look) => game.paint(look),
    lookOf(dressOf(career.teams[YOURS]))
  );
  game.wear(dressOf(career.teams[YOURS]));
  game.arm(career.teams[YOURS].ships[0].gun);
  uiLayer();

  const { queue } = o;
  // Everything the lobby shows comes from this one value; only dispatch
  // changes it, and only through navigate.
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
  const sheetOf = (team: number) => teamSheetView(world.career, team);

  const atStop = (index: number) => {
    const focus = PARTS[index] ?? null;
    game.stage({ framing: ASIDE, focus }, true);
  };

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
        const sailed = world.career;
        void saved.then(() => o.sailed(sailed));
      }
    }
    if (world !== before) present();
    return outcome;
  }

  const port: LobbyPort = {
    send: (command) => dispatch({ type: 'Send', command }).refused,
    open(name, argument) {
      if (name === 'teamSheet') return sheetOpen(argument);
      dispatch({ type: 'Open', screen: name, argument });
    },
    close() {
      const top = topOf(world.nav);
      if (top?.screen === 'opponents' && opponents.back()) {
        trace('nav', 'Close → a team sheet inside opponents goes back');
        return;
      }
      if (world.nav.flow?.screen === 'paper') {
        trace('nav', `Close → paper back: ${paper.back()}`);
        return;
      }
      dispatch({ type: 'Close' });
    },
    enlarge: (card) => dispatch({ type: 'Enlarge', card }),
    replay: () => guide.replay(),
    scene: {
      stop(index) {
        if (index === null) game.stage(null, true);
        else atStop(index);
      },
      wear(livery, emblem) {
        repaint(
          lookOf(
            livery === null
              ? dressOf(world.career.teams[YOURS])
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
          repaint(lookOf(dressOf(world.career.teams[YOURS])), true);
      },
    },
    chart: () => chart,
    marks: () => marks,
  };

  // A team sheet opens inside opponents or the paper: their own business.
  function sheetOpen(argument?: ScreenArgument) {
    const team = argument?.team,
      pick = { person: argument?.person, seat: argument?.role };
    if (team === undefined || team < 0 || team >= world.career.teams.length) {
      trace('nav', 'Open teamSheet → SKIPPED: no such team');
      return;
    }
    if (topOf(world.nav)?.screen === 'opponents') opponents.sheet(team, pick);
    else if (world.nav.flow?.screen === 'paper')
      paper.sheet(sheetOf(team), pick);
    else {
      trace('nav', 'Open teamSheet → SKIPPED: no screen holds team sheets');
      return;
    }
    trace('nav', `Open teamSheet → sheet of team ${team}`);
  }

  const screens = createLobbyScreens(port, settingsPort(settings, audio), {
    seed: world.career.seed,
    newCareer: () => dispatch({ type: 'Open', screen: 'newCareer' }),
    forget: () => port.send({ type: 'ForgetSeen', team: YOURS }),
  });
  const { lobby, ship, planet, opponents, result, offseason, paper } = screens;
  const guide = createGuide({
    host: screens.said,
    mark: (key) => port.send({ type: 'MarkSeen', team: YOURS, id: key }),
  });
  const stages = lobbyPresenters(screens, {
    world: () => world,
    pricing,
    repaint,
    close: () => port.close(),
    ...(o.founded && { founded: o.founded }),
  });

  // The world as the screens show it. Present carries each change from it to
  // the world, leaving screens first; while one leaves slowly, the rest waits.
  let shown: World = {
      career: world.career,
      nav: startNav({ ...world.career, unread: false }),
    },
    leaving = false;

  const find = (stack: readonly Frame[], screen: Frame['screen']) =>
    stack.find((f) => f.screen === screen) ?? null;

  function present() {
    if (leaving || shown === world) return;
    const before = shown,
      after = world;
    shown = after;
    const was = before.nav.stack,
      wasTop = was.at(-1) ?? null;
    const slow: Promise<void>[] = [];
    for (const f of [...was].reverse())
      if (!find(after.nav.stack, f.screen)) {
        const going = stages[f.screen].leave?.(f, f === wasTop, {
          before,
          after,
        });
        if (going) slow.push(going);
      }
    if (slow.length === 0) {
      arrive(before, after);
      return;
    }
    leaving = true;
    trace('show', 'present waits for screens leaving', {
      leaving: slow.length,
    });
    void Promise.all(slow).then(() => {
      leaving = false;
      arrive(before, after);
      present();
    });
  }

  function arrive(before: World, after: World) {
    const was = before.nav.stack,
      now = after.nav.stack;
    const wasTop = was.at(-1) ?? null,
      nowTop = now.at(-1) ?? null;
    const entered = now.filter((f) => !find(was, f.screen));
    for (const f of entered) stages[f.screen].enter?.(f);
    presentFlow(before.nav.flow, after.nav.flow);
    redraw();
    for (const f of entered) {
      const el = stages[f.screen].el();
      if (el) rise(el, true);
    }
    for (const f of now) {
      const old = find(was, f.screen);
      if (!old) continue;
      const covered = f !== nowTop,
        wasCovered = old !== wasTop;
      if (covered !== wasCovered) stages[f.screen].cover?.(covered);
    }
    const lobbyHidden = (w: World) => find(w.nav.stack, 'newCareer') !== null;
    if (lobbyHidden(before) !== lobbyHidden(after))
      fade(lobby.el, !lobbyHidden(after));
    lobby.cover(now.length > 0);
    const from = framing(before.nav),
      to = framing(after.nav);
    if (from !== to)
      if (to === 'ship') atStop(ship.stop());
      else
        game.stage(
          to === 'lifted'
            ? { framing: LIFTED }
            : to === 'beside'
              ? { framing: BESIDE }
              : null,
          true
        );
  }

  function presentFlow(was: Flow | null, now: Flow | null) {
    if (was === now) return;
    const career = world.career;
    if (was?.screen === 'result' && now?.screen !== 'result') result.hide();
    if (was?.screen === 'offseason' && now?.screen !== 'offseason')
      offseason.hide();
    if (was?.screen === 'paper' && now?.screen !== 'paper') paper.hide();
    if (now?.screen === 'result') {
      const race = resultView(career),
        money = moneyView(career);
      if (race && money) result.show(race, money, now.step);
    }
    if (now?.screen === 'offseason') {
      const pages = offseasonPages(career);
      if (pages) offseason.show(pages, now.page);
    }
    if (now?.screen === 'paper' && was?.screen !== 'paper') {
      paper.show(paperView(career));
      if (built) paper.ready();
    }
    if (was !== null && now === null) rise(lobby.el, true);
  }

  function redraw() {
    if (leaving) return;
    const drawn = drawLobby(screens, shown, { pricing, sheetOf });
    guide.hear(drawn.screen, drawn.heard, shown.career.seen, drawn.within);
  }

  expose('redraw', () => redraw());
  expose('career', () => JSON.stringify(world.career));
  present();
  if (world.nav.flow !== null) loaded('result flow');

  const marked = planetMarks(s, world.career, moored.berth).then((m) => {
    marks = m;
  });

  void surveyor()(planetSeed(world.career)).then((c) => {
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
  mooredLoop(services, {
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
    open: (name, argument) => port.open(name, argument),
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
              fade(el, false, MOTION.casting.leave, () => {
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
