import { matchSetup, planetSeed } from '../career/fit.ts';
import { planetView } from '../career/views/planet.ts';
import { assigned } from '../sim/spawn.ts';
import { rulesOf } from '../sim/rules.ts';
import { planStorm } from '../sim/storm.ts';
import { R } from '../math/sphere.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import type { Edit } from '../career/views/negotiation.ts';
import { lobbyView } from '../career/views/lobby.ts';
import { dealView } from '../career/views/deal.ts';
import { negotiationView } from '../career/views/negotiation.ts';
import { teamView } from '../career/views/team.ts';
import { paintView, type PaintEdit } from '../career/views/paint.ts';
import { shipView } from '../career/views/ship.ts';
import { sponsorsView } from '../career/views/sponsors.ts';
import { opponentsView, teamSheetView } from '../career/views/opponents.ts';
import { paperView } from '../career/views/paper.ts';
import { offseasonPages } from '../career/views/offseason.ts';
import { moneyView, resultView } from '../career/views/result.ts';
import { dressOf, lookOf } from '../play/livery-look.ts';
import { createGame } from '../play/game.ts';
import { PARTS, openingPose, type Framing } from '../play/lobby-camera.ts';
import { sunAt } from '../planet/sky/sun.ts';
import type { Chart, PlanetMarks } from '../play/player.ts';
import { surveyor } from '../play/chart-preview.ts';
import { watersOf, type Berther } from '../play/depths-client.ts';
import { rise } from '../ui/widgets/sheet.ts';
import { MOTION } from '../ui/base/tokens.ts';
import { fade, uiLayer } from '../ui/base/page.ts';
import { createLobby } from '../ui/lobby/lobby.ts';
import { createDeal } from '../ui/lobby/deal.ts';
import { createNegotiation } from '../ui/lobby/negotiation.ts';
import type {
  LobbyPort,
  ScreenArgument,
  ScreenName,
} from '../ui/lobby/port.ts';
import { createPaint } from '../ui/lobby/paint.ts';
import { createShip } from '../ui/lobby/ship.ts';
import { createSponsors } from '../ui/lobby/sponsors.ts';
import { createPlanet } from '../ui/lobby/planet.ts';
import { createOpponents } from '../ui/lobby/opponents.ts';
import { createOffseason } from '../ui/lobby/offseason.ts';
import { createPaper } from '../ui/lobby/paper.ts';
import { createResult } from '../ui/lobby/result.ts';
import { createTeam } from '../ui/lobby/team.ts';
import { createSettingsScreen } from '../ui/lobby/settings.ts';
import { createNewCareer } from '../ui/lobby/new-career.ts';
import { newCareerView } from '../career/views/new-career.ts';
import type { NewCareerPort } from '../ui/lobby/port.ts';
import type { Settings } from '../ui/widgets/settings.ts';
import { PLAIN } from '../play/livery-look.ts';
import { rolled } from '../planet/seeds.ts';
import { createAudio } from '../audio/audio.ts';
import { loaded } from '../render/load.ts';
import type { Hearing } from '../audio/listen.ts';
import { view } from '../ui/base/page.ts';
import { onBeats } from '../ui/base/beats.ts';
import { onPressed } from '../ui/base/touch.ts';
import { deviceStore, keepSettings, keptSettings } from './settings-store.ts';
import { begun, type Founded } from './launch.ts';
import { createInput } from '../ui/sea/input.ts';
import type { Stage } from './stage.ts';
import { painter } from './repaint.ts';
import { MOORED_SHIP } from './moored-ship.ts';
import type { SaveQueue } from './save.ts';
import { careerSummary, changedFields, commandOf } from './career-trace.ts';
import { compact, expose, trace, watch } from '../ui/base/trace.ts';
import { block } from '../ui/base/tap-gate.ts';
import { named, nowhere, type Anchor } from '../ui/guide/bubble-host.ts';
import { createGuide } from '../ui/guide/guide.ts';
import {
  linesOf,
  type Facts,
  type Line,
  type Spoken,
} from '../career/guide.ts';
import { play } from '../ui/base/sequence.ts';
import {
  check,
  framing,
  navigate,
  signed,
  startNav,
  topOf,
  type Flow,
  type Frame,
  type NavEvent,
  type Outcome,
  type World,
} from './lobby-nav.ts';

const LIFTED: Framing = { center: [0, -0.5], size: 0.86 };
const ASIDE: Framing = { center: [-0.3, 0.02], size: 0.82 };
const BESIDE: Framing = { center: [0.34, -0.04], size: 0.66 };

type Ashore = {
  open(screen: ScreenName, argument?: ScreenArgument): void;
  state(): CareerState;
  settled: Promise<void>;
  leave(): Crew;
};

export type Crew = Awaited<ReturnType<typeof anchorage>> & {
  audio: ReturnType<typeof createAudio>;
};

export async function anchorage(
  s: Stage,
  two: boolean,
  hands?: () => { leftHanded: boolean; sensitivity: number }
) {
  const { waters, berth } = await watersOf(s.world.seed, s.world.land);
  const { climate } = s.world,
    sun = sunAt(climate.sunPlaces, climate.timeOfDay, s.start.at);
  const opening = openingPose(s.start.at, s.world.wind(s.start.at), sun);
  const start = { at: s.start.at, bearing: opening.bearing };
  const game = createGame(s.world, s.anchors, waters, start, MOORED_SHIP);
  game.moor(two, opening.side);
  const input = createInput(s.canvas, () => game.steering(), hands);
  return { game, input, berth };
}

async function markedOn(
  s: Stage,
  state: CareerState,
  berth: Berther
): Promise<PlanetMarks> {
  const setup = matchSetup(state, { hands: 'player' });
  const { spawns } = await berth(setup.match, setup.ships.length);
  const at = assigned(spawns, setup.match, setup.ships);
  const ours = setup.ships.flatMap((ship, id) =>
    ship.team === YOURS && at[id] ? [at[id].at] : []
  );
  const table = rulesOf(setup.storm).storm,
    first = table.phases[0];
  const center = planStorm(
    setup.match,
    (p) => -s.world.planet.height(p),
    table
  )[0];
  const home = ours[0] ?? s.start.at;
  return {
    berths: [home, ours[1] ?? home],
    storm: { center, radius: first.radius / R },
  };
}

export async function ashore(
  s: Stage,
  career: CareerState,
  o: {
    queue: SaveQueue;
    sailed(state: CareerState): void;
    ready(): Promise<void>;
    founded?(founded: Founded): void;
  }
): Promise<Ashore> {
  const device = deviceStore();
  let settings: Settings = keptSettings(device),
    gone = false;
  const crew = await anchorage(s, true, () => settings);
  const { game, input } = crew;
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
    version = 0,
    founding: { el: HTMLElement } | null = null;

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

  const lobby = createLobby(port);
  const team = createTeam(port);
  const deal = createDeal(port);
  const negotiation = createNegotiation(port);
  const ship = createShip(port);
  const paint = createPaint(port);
  const sponsors = createSponsors(port);
  const planet = createPlanet(port);
  const opponents = createOpponents(port);
  const settingsScreen = createSettingsScreen(
    {
      get: () => settings,
      set(next) {
        settings = next;
        keepSettings(device, next);
      },
      heard(id) {
        if (id === 'sound') audio.sample();
      },
    },
    {
      seed: world.career.seed,
      newCareer: () => dispatch({ type: 'Open', screen: 'newCareer' }),
      forget: () => port.send({ type: 'ForgetSeen', team: YOURS }),
    }
  );
  const said = document.createElement('div');
  said.className = 'said-host';
  said.style.cssText =
    'position:absolute;inset:0;pointer-events:none;z-index:3';
  uiLayer().append(said);
  const guide = createGuide({
    host: said,
    mark: (key) => port.send({ type: 'MarkSeen', team: YOURS, id: key }),
  });
  const result = createResult(port);
  const offseason = createOffseason(port);
  const paper = createPaper(port);
  for (const [name, el] of Object.entries({
    lobby: lobby.el,
    team: team.el,
    deal: deal.el,
    negotiation: negotiation.el,
    ship: ship.el,
    paint: paint.el,
    sponsors: sponsors.el,
    planet: planet.el,
    opponents: opponents.el,
    settings: settingsScreen.el,
    result: result.el,
    offseason: offseason.el,
    paper: paper.el,
  }))
    el.dataset.ui = name;
  function foundingScreen(): HTMLElement {
    const ncPort: NewCareerPort = {
      start(options) {
        o.founded?.(begun(options));
      },
      close: () => port.close(),
      scene: {
        wear(livery, emblem) {
          repaint(
            livery === null
              ? { ...PLAIN, emblem: emblem ?? PLAIN.emblem }
              : lookOf({ ...livery, emblem: emblem ?? undefined })
          );
        },
      },
    };
    const screen = createNewCareer(ncPort),
      seed = rolled(Math.random);
    screen.el.dataset.ui = 'new-career';
    screen.show((form) =>
      newCareerView(form, { rolled: seed, existing: true })
    );
    return screen.el;
  }

  // How each screen comes, goes, and steps aside for one over it. These only
  // carry out a change navigate already made; none of them decides anything.
  // A screen may leave slowly, showing what made it go: the rest of the
  // change waits for it, and a tap meanwhile only hurries it to its end.
  type Change = { before: World; after: World };
  type Presenter = {
    el: () => HTMLElement | null;
    enter?(f: Frame): void;
    leave?(f: Frame, seen: boolean, change: Change): Promise<void> | void;
    cover?(on: boolean): void;
  };
  const dress = (w: World) => JSON.stringify(dressOf(w.career.teams[YOURS]));
  const sheetStage = (el: HTMLElement, reset?: () => void): Presenter => ({
    el: () => el,
    leave(_f, seen) {
      rise(el, false, !seen);
      reset?.();
    },
    cover: (on) => fade(el, !on),
  });
  const stages: Record<Frame['screen'], Presenter> = {
    team: sheetStage(team.el, () => team.reset()),
    deal: { ...sheetStage(deal.el), enter: () => deal.open() },
    negotiation: {
      ...sheetStage(negotiation.el),
      leave(f, seen, { before, after }) {
        const off = () => {
          rise(negotiation.el, false, !seen);
          negotiation.reset();
        };
        const person = f.screen === 'negotiation' ? f.person : -1;
        const sealing =
          seen && !signed(before.career, person) && signed(after.career, person)
            ? negotiation.seal(pricing(person))
            : null;
        if (!sealing) return off();
        return sealing.then(off);
      },
    },
    ship: {
      ...sheetStage(ship.el, () => ship.reset()),
      enter: (f) => ship.open(f.screen === 'ship' ? f.stop : 0),
    },
    paint: {
      ...sheetStage(paint.el),
      enter: () => paint.open(),
      leave(_f, seen, { before, after }) {
        const off = () => {
          rise(paint.el, false, !seen);
          repaint(lookOf(dressOf(after.career.teams[YOURS])));
        };
        if (!seen || dress(before) === dress(after)) return off();
        return play('paint hold', [{ ms: MOTION.painted.hold }]).then(off);
      },
    },
    sponsors: {
      ...sheetStage(sponsors.el, () => sponsors.reset()),
      enter: () => sponsors.open(),
    },
    opponents: {
      ...sheetStage(opponents.el, () => opponents.reset()),
      enter: () => opponents.open(),
    },
    planet: {
      el: () => null,
      enter() {
        planet.show(planetView(world.career));
        planet.open();
      },
      leave: () =>
        new Promise<void>((done) => {
          const release = block(() => planet.finish());
          planet.close(() => {
            release();
            done();
          });
        }),
    },
    settings: {
      el: () => null,
      enter: () => settingsScreen.open(),
      leave: () => settingsScreen.close(),
      cover: (on) => (on ? settingsScreen.close() : settingsScreen.open()),
    },
    newCareer: {
      el: () => founding?.el ?? null,
      enter() {
        founding = { el: foundingScreen() };
      },
      leave() {
        const leaving = founding?.el;
        founding = null;
        if (!leaving) return;
        rise(leaving, false);
        window.setTimeout(() => leaving.remove(), MOTION.sheet.leave);
        repaint(lookOf(dressOf(world.career.teams[YOURS])));
      },
    },
  };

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

  // Draws every open screen from the world as the screens show it.
  function redraw() {
    if (leaving) return;
    const { career, nav } = shown;
    trace('draw', 'redraw', { stack: nav.stack.map((f) => f.screen) });
    const top = nav.stack.at(-1) ?? null;
    let heard: Line[] = [],
      within: Anchor = nowhere;
    const hear = <S extends Spoken>(
      screen: S,
      facts: Facts[S],
      el: ParentNode
    ) => {
      heard = linesOf(screen, facts);
      within = named(el);
    };
    if (nav.flow === null) {
      const v = lobbyView(career);
      lobby.show(v);
      if (top === null) hear('lobby', v, lobby.el);
    }
    if (nav.flow?.screen === 'paper') paper.update(sheetOf);
    if (top === null)
      switch (nav.flow?.screen) {
        case 'result': {
          const race = resultView(career),
            money = moneyView(career);
          if (race && money) hear('result', { race, money }, result.el);
          break;
        }
        case 'offseason': {
          const pages = offseasonPages(career);
          if (pages) hear('offseason', pages, offseason.el);
          break;
        }
        case 'paper':
          hear('paper', paperView(career), paper.el);
          break;
      }
    for (const f of nav.stack)
      switch (f.screen) {
        case 'team': {
          const v = teamView(career);
          team.show(v, f.enlarged);
          if (f === top) hear('team', v, team.el);
          break;
        }
        case 'deal': {
          const v = dealView(career, f.role);
          deal.show(v, f.enlarged);
          if (f === top) hear('deal', v, deal.el);
          break;
        }
        case 'negotiation': {
          const v = negotiation.show(pricing(f.person));
          if (v && f === top) hear('negotiation', v, negotiation.el);
          break;
        }
        case 'ship': {
          const v = ship.show((line) => shipView(career, line));
          if (f === top) hear('ship', v, ship.el);
          break;
        }
        case 'paint':
          paint.show((edit: PaintEdit | null) => paintView(career, edit));
          break;
        case 'sponsors': {
          const v = sponsorsView(career);
          sponsors.show(v);
          if (f === top) hear('sponsors', v, sponsors.el);
          break;
        }
        case 'planet': {
          const v = planetView(career);
          planet.show(v);
          if (f === top) hear('planet', v, planet.el);
          break;
        }
        case 'opponents': {
          const v = opponentsView(career);
          opponents.show(v, sheetOf);
          if (f === top) hear('opponents', v, opponents.el);
          break;
        }
      }
    guide.hear(
      top?.screen ?? nav.flow?.screen ?? 'lobby',
      heard,
      career.seen,
      within
    );
  }

  expose('redraw', () => redraw());
  expose('career', () => JSON.stringify(world.career));
  present();
  if (world.nav.flow !== null) loaded('result flow');

  const marked = markedOn(s, world.career, crew.berth).then((m) => {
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
  const audio = createAudio(s.world.planet.height);
  const status = Object.assign({}, game.status(), game.kit());
  const hearing: Hearing = {
    scene: game.snapshot(),
    status,
    screen: 'lobby',
    map: false,
  };
  onPressed(uiLayer(), () => {
    if (!gone) audio.tap(hearing.screen);
  });
  onBeats(uiLayer(), (b) => {
    if (uncovered) audio.cue(b);
  });
  audio.level(settings.sound);
  void s.draw((dt) => {
    game.step(dt, input.read());
    const scene = game.snapshot();
    const sky = aloft ? planet.step(dt, scene.eye) : null;
    if (sky) scene.eye = sky;
    hearing.scene = scene;
    hearing.status = Object.assign(
      status,
      game.status(view.w, view.h),
      game.kit()
    );
    hearing.screen =
      topOf(world.nav)?.screen === 'settings' ? 'settings' : 'lobby';
    audio.update(hearing, settings.sound, dt);
    return scene;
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
      Array.from(layer.children).forEach((el) => {
        if (!(el instanceof HTMLElement)) return;
        fade(el, false, MOTION.casting.leave);
        window.setTimeout(() => el.remove(), MOTION.casting.leave);
      });
      return { ...crew, audio };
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
