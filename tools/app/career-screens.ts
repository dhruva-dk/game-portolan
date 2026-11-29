import { runLobby } from '../../src/app/lobby-scene.ts';
import { saveQueue } from '../../src/app/save.ts';
import { memoryStore } from './memory-store.ts';
import { planetSeed } from '../../src/career/fit.ts';
import {
  gunned,
  haggled,
  owing,
  recorded,
  rehearsed,
  reported,
  sponsored,
  wintered,
} from '../career/staging.ts';
import {
  ROLES,
  YOURS,
  type CareerState,
  type Role,
} from '../../src/career/state.ts';
import { REPOSSESSION } from '../../src/career/tuning.ts';
import {
  SEATS,
  opponentsView,
  teamSheetView,
} from '../../src/career/views/opponents.ts';
import { seedOf } from '../../src/planet/seeds.ts';
import { KINDS } from '../../src/sim/gun-kinds.ts';
import { uiLayer } from '../../src/ui/base/page.ts';
import { number, params, safeArea, setupOf, type Setup } from './params.ts';
import type { Plan } from './plan.ts';

export const CAREER_SCREENS = [
  'lobby',
  'team',
  'deal',
  'negotiation',
  'ship',
  'paint',
  'sponsors',
  'planet',
  'opponents',
  'settings',
  'result',
  'offseason',
  'paper',
] as const;

export const FIXED_PLANET = 'portolan';

type Chosen = NonNullable<Parameters<typeof rehearsed>[3]>;
type Haggle = Parameters<typeof haggled>[2][number];

const HAGGLES: readonly Haggle[] = ['refuse', 'counter', 'sign'];

export function lobbyAt(q: Record<string, string>) {
  const at = new URL(location.href);
  at.search = new URLSearchParams({ debug: '', screen: 'lobby', ...q })
    .toString()
    .replace('debug=', 'debug');
  location.replace(at.href);
}

function roleOf(career: CareerState): Role {
  const deals = career.teams[YOURS].deals,
    asked = ROLES.find((role) => role === params().get('role')),
    scout = career.teams[YOURS].scoutSeat;
  return (
    asked ??
    [scout, ...ROLES].find((r) => (deals[r]?.candidates.length ?? 0) > 0) ??
    scout
  );
}

function talkedTo(career: CareerState, role: Role) {
  const team = career.teams[YOURS],
    renewal = params().has('renew'),
    picked = Math.floor(number('pick', 0)),
    person = renewal
      ? team.seats[role]
      : (team.deals[role]?.candidates[picked] ?? null);
  if (person === null) return null;
  const plan = (params().get('offers') ?? '')
    .split(',')
    .flatMap((h) => HAGGLES.filter((want) => want === h));
  const known = params().has('report') ? reported(career, person) : career;
  return { person, renewal, state: haggled(known, person, plan) };
}

function chosen(): Chosen {
  const name = params().get('name'),
    dye = params().get('dye'),
    pattern = params().get('pattern'),
    emblem = params().get('emblem');
  return {
    ...(name === null ? {} : { name }),
    ...(dye === null && pattern === null
      ? {}
      : { livery: { dye: Number(dye ?? 0), pattern: Number(pattern ?? 0) } }),
    ...(emblem === null ? {} : { emblem: Number(emblem) }),
  };
}

export function careerScreen(
  screen: (typeof CAREER_SCREENS)[number],
  release: Setup
): Plan {
  const races = Math.max(0, Math.floor(number('races', 0)));
  const roles = (params().get('approach') ?? '')
    .split(',')
    .flatMap((r) => ROLES.filter((role) => role === r));
  const flowing =
    screen === 'result' || screen === 'offseason' || screen === 'paper';
  const raced = rehearsed(
      params().get('seed') ?? undefined,
      flowing ? Math.max(1, races) - 1 : races,
      flowing ? [] : roles,
      chosen()
    ),
    signed = params().has('signed') ? wintered(raced) : raced,
    owed = params().get('balance');
  const owes = owed === null ? signed : owing(signed, Number(owed));
  const guns = (params().get('guns') ?? '').split(',').flatMap((pair) => {
    const [k, level] = pair.split(':');
    return KINDS.filter((kind) => kind === k).map((kind) => [
      kind,
      Number(level),
    ]);
  });
  const fitted =
    guns.length > 0 ? gunned(owes, Object.fromEntries(guns)) : owes;
  const priced = params().has('sponsors')
    ? sponsored(fitted, Math.floor(number('sponsors', 0)))
    : fitted;
  const role = roleOf(priced),
    talk = screen === 'negotiation' ? talkedTo(priced, role) : null,
    talked = talk === null ? priced : talk.state,
    career = flowing
      ? recorded(
          params().has('special')
            ? owing(talked, REPOSSESSION.below * 4)
            : talked,
          roles
        )
      : talked;
  const planet = planetSeed(career);
  return {
    kind: 'scene',
    setup: {
      ...setupOf(release),
      seed: seedOf(planet),
      name: planet,
      meter: params().has('meter'),
    },
    two: true,
    hands: 'kept',
    run(services, cover) {
      safeArea(uiLayer());
      const lobby = runLobby(services, career, {
        queue: saveQueue(memoryStore()),
        ready: () => cover.show(false),
        started({ options }) {
          lobbyAt({
            seed: options.seed,
            name: options.name,
            dye: String(options.livery.dye),
            pattern: String(options.livery.pattern),
            emblem: String(options.emblem),
          });
        },
        racing() {
          const at = new URL(location.href);
          at.searchParams.set('races', String(races + 1));
          at.searchParams.delete('signed');
          at.searchParams.delete('balance');
          location.replace(at.href);
        },
      });
      opened(lobby, screen, career, role, talk);
    },
  };
}

function opened(
  lobby: ReturnType<typeof runLobby>,
  screen: (typeof CAREER_SCREENS)[number],
  career: CareerState,
  role: Role,
  talk: ReturnType<typeof talkedTo>
) {
  if (screen === 'sponsors' || screen === 'settings') {
    lobby.open(screen);
    return;
  }
  if (screen === 'offseason') {
    lobby.open('offseason', { page: Math.floor(number('page', 1)) });
    return;
  }
  if (screen === 'result' || screen === 'paper') {
    const step = screen === 'paper' ? 3 : Math.floor(number('step', 1));
    if (step === 2) lobby.open('result', { step });
    if (step === 3) lobby.open('offseason', { page: 4 });
    return;
  }
  if (screen === 'planet') {
    void lobby.settled.then(() => lobby.open(screen));
    return;
  }
  if (screen === 'opponents') {
    lobby.open(screen);
    const place = Number(params().get('team')),
      row = opponentsView(career).rows.find((r) => r.place === place);
    if (!row) return;
    const seat = SEATS.find((s) => s === params().get('card')),
      card = teamSheetView(career, row.team).cards.find((c) => c.seat === seat),
      person = card?.card?.person ?? null;
    lobby.open('teamSheet', {
      team: row.team,
      ...(person !== null
        ? { person }
        : seat !== undefined && seat !== 'owner'
          ? { role: seat }
          : {}),
    });
    return;
  }
  if (screen === 'ship' || screen === 'paint') {
    lobby.open('ship', { stop: Math.floor(number('stop', 0)) });
    if (screen === 'paint') lobby.open('paint');
    return;
  }
  if (screen !== 'lobby') lobby.open('team');
  if (screen === 'deal' || (talk !== null && !talk.renewal))
    lobby.open('deal', { role });
  if (talk !== null) lobby.open('negotiation', { person: talk.person });
}
