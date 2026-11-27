import type { Command, Reason } from '../career/commands.ts';
import { matchSetup, planetSeed } from '../career/fit.ts';
import { planetView } from '../career/views/planet.ts';
import { assigned } from '../sim/spawn.ts';
import { rulesOf } from '../sim/rules.ts';
import { planStorm } from '../sim/storm.ts';
import { R } from '../world/sphere.ts';
import { YOURS, type CareerState, type Role } from '../career/state.ts';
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
import {
  peopleView,
  tableView,
  winterView,
} from '../career/views/offseason.ts';
import { moneyView, resultView } from '../career/views/result.ts';
import { dressOf, lookOf } from '../play/colors.ts';
import { createGame } from '../play/game.ts';
import { PARTS, openingPose, type Framing } from '../play/anchorage.ts';
import { sunAt } from '../world/sun.ts';
import type { Chart, PlanetMarks } from '../play/player.ts';
import { surveyor } from '../play/preview.ts';
import { watersOf, type Berther } from '../play/setup.ts';
import { rise } from '../ui/base/sheet.ts';
import { MOTION } from '../ui/base/house.ts';
import { fade, uiLayer } from '../ui/base/ui.ts';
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
import type { Settings } from '../ui/base/settings.ts';
import { PLAIN } from '../play/colors.ts';
import { rolled } from '../world/seeds.ts';
import { createAudio } from '../audio/audio.ts';
import { loaded } from '../render/load.ts';
import type { Hearing } from '../audio/listen.ts';
import { view } from '../ui/base/ui.ts';
import { onBeats } from '../ui/base/beat.ts';
import { onPressed } from '../ui/base/touch.ts';
import { deviceStore, keepSettings, keptSettings } from './kept.ts';
import { begun, type Founded } from './launch.ts';
import { createInput } from '../ui/sea/input.ts';
import type { Stage } from './debug.ts';
import { painter } from './painter.ts';
import { RACE_SHIP } from './race.ts';
import { sendAndSave, type SaveQueue } from './save.ts';
import { careerSummary, changedFields, commandOf } from './observe.ts';
import { compact, later, trace, watch } from '../ui/base/trace.ts';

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
  const game = createGame(s.world, s.anchors, waters, start, RACE_SHIP);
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
    ready(): void;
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
  let state = career,
    chart: Chart | null = null,
    marks: PlanetMarks | null = null,
    aloft = false,
    open: ScreenName | null = null,
    dealt: Role | null = null,
    talking: number | null = null,
    painting = false,
    founding: { el: HTMLElement } | null = null,
    flowing: 'result' | 'offseason' | 'paper' | null =
      career.unread && career.lastRace !== null ? 'result' : null,
    built = false;

  const pricing = (person: number) => (edit: Edit | null) =>
    negotiationView(state, person, edit);

  let held = false,
    version = 0;
  const flags = () => ({
    open,
    dealt,
    talking,
    painting,
    founding: founding !== null,
    flowing,
    held,
  });
  watch('nav', flags, true);
  watch('career', () => ({ version, ...careerSummary(state) }));
  const redraw = () => {
    trace('draw', 'redraw', { lobby: !held && flowing === null, ...flags() });
    if (!held && flowing === null) lobby.show(lobbyView(state));
    if (flowing === 'paper') paper.update(sheetOf);
    if (open === 'team') team.show(teamView(state));
    if (dealt !== null) deal.show(dealView(state, dealt));
    if (talking !== null) negotiation.show(pricing(talking));
    if (open === 'ship') ship.show((line) => shipView(state, line));
    if (open === 'sponsors') sponsors.show(sponsorsView(state));
    if (open === 'planet') planet.show(planetView(state));
    if (open === 'opponents') opponents.show(opponentsView(state), sheetOf);
    if (painting)
      paint.show((edit: PaintEdit | null) => paintView(state, edit));
  };

  const sheetOf = (team: number) => teamSheetView(state, team);

  const atStop = (index: number) => {
    const focus = PARTS[index] ?? null;
    game.stage({ framing: ASIDE, focus }, true);
  };

  const port: LobbyPort = {
    send(command: Command): Reason | null {
      const before = state;
      const { applied, saved } = sendAndSave(queue, state, command);
      if (!applied.ok) {
        trace(
          'career',
          `${command.type} refused: ${applied.reason}`,
          commandOf(command)
        );
        return applied.reason;
      }
      state = applied.state;
      version++;
      trace('career', `${command.type} applied, v${version}`, {
        command: commandOf(command),
        changed: changedFields(before, state),
      });
      trace('career', 'yours', careerSummary(state));
      if (command.type === 'FitGun') game.arm(state.teams[YOURS].ships[0].gun);
      if (command.type === 'Offer') {
        held = true;
        later('offer-suspense', MOTION.suspense.ms, () => {
          held = false;
          redraw();
        });
      }
      if (command.type === 'MarkRead' && flowing !== null) ended();
      redraw();
      if (state.phase === 'racing') void saved.then(() => o.sailed(state));
      return null;
    },
    open(name, argument) {
      const before = flags(),
        took = opening(name, argument);
      trace('nav', `open ${name} → ${took}`, {
        ...(argument && { argument }),
        before,
        ...(compact(before) !== compact(flags()) && { after: flags() }),
      });
    },
    close() {
      const before = flags(),
        took = closing();
      trace('nav', `close → ${took}`, {
        before,
        ...(compact(before) !== compact(flags()) && { after: flags() }),
      });
    },
    scene: {
      stop(index) {
        if (index === null) game.stage(null, true);
        else atStop(index);
      },
      wear(livery, emblem) {
        repaint(
          lookOf(
            livery === null
              ? dressOf(state.teams[YOURS])
              : { ...livery, emblem: emblem ?? state.teams[YOURS].emblem }
          )
        );
      },
      planet(on) {
        aloft = on;
      },
      jolt(kind) {
        game.jolt(kind);
        if (kind === 'painted')
          repaint(lookOf(dressOf(state.teams[YOURS])), true);
      },
    },
    chart: () => chart,
    marks: () => marks,
  };

  function opening(name: ScreenName, argument?: ScreenArgument): string {
    const role = argument?.role;
    const person = argument?.person;
    if (flowing !== null) {
      flow(name, argument);
      return `flow (${flowing})`;
    }
    if (open === 'team' && talking === null && name === 'negotiation') {
      if (person === undefined) return 'SKIPPED: no person given';
      talking = person;
      negotiation.show(pricing(person));
      rise(negotiation.el, true);
      fade(dealt === null ? team.el : deal.el, false);
      return 'negotiation';
    }
    if (open === 'team' && dealt === null && name === 'deal' && role) {
      dealt = role;
      deal.open();
      deal.show(dealView(state, role));
      rise(deal.el, true);
      fade(team.el, false);
      return 'deal';
    }
    if (open === 'ship' && !painting && name === 'paint') {
      painting = true;
      paint.open();
      paint.show((edit) => paintView(state, edit));
      rise(paint.el, true);
      fade(ship.el, false);
      game.stage({ framing: BESIDE }, true);
      return 'paint';
    }
    if (open === null && name === 'ship') {
      open = name;
      ship.open(argument?.stop ?? 0);
      ship.show((line) => shipView(state, line));
      rise(ship.el, true);
      lobby.cover(true);
      atStop(ship.stop());
      return 'ship';
    }
    if (open === null && name === 'planet') {
      open = name;
      planet.show(planetView(state));
      planet.open();
      lobby.cover(true);
      return 'planet';
    }
    if (open === 'opponents' && name === 'teamSheet') {
      const team = argument?.team;
      if (team === undefined || team < 0 || team >= state.teams.length)
        return 'SKIPPED: no such team';
      opponents.sheet(team, { person: argument?.person, seat: argument?.role });
      return 'teamSheet';
    }
    if (open === null && name === 'opponents') {
      open = name;
      opponents.open();
      opponents.show(opponentsView(state), sheetOf);
      rise(opponents.el, true);
      lobby.cover(true);
      game.stage({ framing: BESIDE }, true);
      return 'opponents';
    }
    if (open === null && name === 'sponsors') {
      open = name;
      sponsors.open();
      sponsors.show(sponsorsView(state));
      rise(sponsors.el, true);
      lobby.cover(true);
      game.stage({ framing: LIFTED }, true);
      return 'sponsors';
    }
    if (open === null && name === 'settings') {
      open = name;
      settingsScreen.open();
      lobby.cover(true);
      return 'settings';
    }
    if (open === null && name === 'team') {
      open = name;
      team.show(teamView(state));
      rise(team.el, true);
      lobby.cover(true);
      game.stage({ framing: LIFTED }, true);
      return 'team';
    }
    return 'SKIPPED: no rule opens this screen from here';
  }

  function closing(): string {
    if (flowing === 'paper') {
      paper.back();
      return 'paper back';
    }
    if (flowing !== null) return `SKIPPED: in the ${flowing} flow`;
    if (founding !== null) return 'SKIPPED: founding a new career';
    if (open === 'settings') {
      open = null;
      settingsScreen.close();
      lobby.cover(false);
      return 'settings';
    }
    if (painting) {
      painting = false;
      rise(paint.el, false);
      repaint(lookOf(dressOf(state.teams[YOURS])));
      fade(ship.el, true);
      atStop(ship.stop());
      return 'paint';
    }
    if (open === 'ship') {
      open = null;
      rise(ship.el, false);
      ship.reset();
      lobby.cover(false);
      game.stage(null, true);
      return 'ship';
    }
    if (open === 'planet') {
      planet.close(() => {
        trace(
          'nav',
          `planet closed${open === 'planet' ? '' : ' (already left)'}`
        );
        if (open !== 'planet') return;
        open = null;
        lobby.cover(false);
      });
      return 'planet (open stays planet until it lands)';
    }
    if (open === 'opponents') {
      if (opponents.back()) return 'opponents back';
      open = null;
      rise(opponents.el, false);
      opponents.reset();
      lobby.cover(false);
      game.stage(null, true);
      return 'opponents';
    }
    if (open === 'sponsors') {
      open = null;
      rise(sponsors.el, false);
      sponsors.reset();
      lobby.cover(false);
      game.stage(null, true);
      return 'sponsors';
    }
    if (talking !== null) {
      talking = null;
      rise(negotiation.el, false);
      negotiation.reset();
      if (dealt !== null && state.teams[YOURS].deals[dealt] !== null) {
        fade(deal.el, true);
        return 'negotiation (back to the deal)';
      }
      if (dealt !== null) {
        dealt = null;
        rise(deal.el, false, true);
      }
      fade(team.el, true);
      return 'negotiation (back to the team)';
    }
    if (dealt !== null) {
      if (deal.back()) return 'deal back (card shrunk)';
      dealt = null;
      rise(deal.el, false);
      fade(team.el, true);
      return 'deal';
    }
    if (open === null) return 'SKIPPED: nothing open';
    if (team.back()) return 'team back (card shrunk)';
    open = null;
    rise(team.el, false);
    team.reset();
    lobby.cover(false);
    game.stage(null, true);
    return 'team';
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
    { seed: state.seed, newCareer: startOver }
  );

  function startOver() {
    if (founding !== null) return;
    const ncPort: NewCareerPort = {
      start(options) {
        o.founded?.(begun(options));
      },
      close() {
        if (founding === null) return;
        const leaving = founding.el;
        founding = null;
        rise(leaving, false);
        window.setTimeout(() => leaving.remove(), MOTION.sheet.leave);
        repaint(lookOf(dressOf(state.teams[YOURS])));
        game.stage(null, true);
        fade(lobby.el, true);
        settingsScreen.open();
      },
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
    founding = { el: screen.el };
    screen.el.dataset.ui = 'new-career';
    trace('nav', 'new career opened');
    settingsScreen.close();
    fade(lobby.el, false);
    game.stage({ framing: BESIDE }, true);
    screen.show((form) =>
      newCareerView(form, { rolled: seed, existing: true })
    );
  }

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
  watch('screens', () => ({
    team: team.state(),
    deal: deal.state(),
    negotiation: negotiation.state(),
    lobby: lobby.state(),
  }));
  redraw();

  function flow(name: ScreenName, argument?: ScreenArgument) {
    trace('nav', `flow ${name}`, { flowing, ...(argument && { argument }) });
    const race = resultView(state),
      money = moneyView(state);
    if (flowing === 'result' && name === 'result' && race && money) {
      result.show(race, money, argument?.step ?? 1);
      return;
    }
    const pages = winterPages();
    if (flowing === 'result' && name === 'paper' && pages) {
      flow('offseason', { page: 1 });
      return;
    }
    const page = argument?.page ?? 1;
    if (
      (flowing === 'result' || flowing === 'offseason') &&
      name === 'offseason' &&
      pages &&
      page < 4
    ) {
      flowing = 'offseason';
      result.hide();
      offseason.show(pages, Math.max(1, page));
      return;
    }
    if (
      (flowing === 'result' || flowing === 'offseason') &&
      (name === 'paper' || name === 'offseason')
    ) {
      flowing = 'paper';
      result.hide();
      offseason.hide();
      paper.show(paperView(state));
      if (built) paper.ready();
      return;
    }
    const team = argument?.team;
    if (
      flowing === 'paper' &&
      name === 'teamSheet' &&
      team !== undefined &&
      team >= 0 &&
      team < state.teams.length
    )
      paper.sheet(sheetOf(team), {
        person: argument?.person,
        seat: argument?.role,
      });
  }

  function winterPages() {
    if (state.phase !== 'offseason') return null;
    const table = tableView(state),
      people = peopleView(state),
      winter = winterView(state);
    return table && people && winter ? { table, people, winter } : null;
  }

  function ended() {
    trace('nav', `flow ended (was ${flowing})`);
    flowing = null;
    result.hide();
    offseason.hide();
    paper.hide();
    rise(lobby.el, true);
  }

  if (flowing === 'result') {
    flow('result');
    loaded('result flow');
  }

  const marked = markedOn(s, state, crew.berth).then((m) => {
    marks = m;
  });

  void surveyor()(planetSeed(state)).then((c) => {
    chart = c;
    redraw();
  });

  let uncovered = flowing !== null;
  if (flowing !== null) o.ready();
  else
    void s.ready.then(() => {
      o.ready();
      uncovered = true;
      lobby.arrive();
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
    hearing.screen = open === 'settings' ? 'settings' : 'lobby';
    audio.update(hearing, settings.sound, dt);
    return scene;
  });

  const settled = Promise.all([marked, s.ready]).then(() => {
    built = true;
    if (flowing === 'paper') paper.ready();
  });

  return {
    open: (name, argument) => port.open(name, argument),
    state: () => state,
    settled,
    leave() {
      trace('nav', 'leaving the lobby for the race', flags());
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
