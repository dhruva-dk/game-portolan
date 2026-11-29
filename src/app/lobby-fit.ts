import { YOURS, type CareerState, type Role } from '../career/state.ts';
import { dealView } from '../career/views/deal.ts';
import { negotiationView } from '../career/views/negotiation.ts';
import { teamSheetView } from '../career/views/opponents.ts';
import { teamView } from '../career/views/team.ts';
import { PARENT, type Frame, type Sheet, type World } from './lobby-frames.ts';

export const signed = (career: CareerState, person: number) =>
  negotiationView(career, person)?.answer === 'signed';

export const cardOn = (career: CareerState, role: Role) => {
  const card = teamView(career).seats.find((s) => s.role === role)?.card;
  return card ? card.person : undefined;
};

const stillShown = (career: CareerState, f: Frame) =>
  f.screen !== 'team' ||
  f.enlarged === null ||
  cardOn(career, f.enlarged) === f.holder;

export const candidate = (career: CareerState, role: Role, person: number) =>
  dealView(career, role).candidates.some((c) => c.card.person === person);

export const hasTeam = (career: CareerState, team: number) =>
  Number.isInteger(team) && team >= 0 && team < career.teams.length;

export const shows = (career: CareerState, team: number, card: number) =>
  teamSheetView(career, team).cards[card]?.card != null;

function fitSheet(career: CareerState, sheet: Sheet | null): Sheet | null {
  if (sheet === null) return null;
  if (!hasTeam(career, sheet.team)) return null;
  if (sheet.enlarged !== null && !shows(career, sheet.team, sheet.enlarged))
    return { ...sheet, enlarged: null };
  return sheet;
}

function valid(career: CareerState, f: Frame): boolean {
  switch (f.screen) {
    case 'deal':
      return career.teams[YOURS].deals[f.role] !== null;
    case 'negotiation':
      return (
        negotiationView(career, f.person) !== null && !signed(career, f.person)
      );
    default:
      return true;
  }
}

export function fit(world: World): World {
  const { career, nav } = world;
  const kept: Frame[] = [];
  for (const f of nav.stack) {
    const under = kept.at(-1)?.screen ?? null;
    if (!PARENT[f.screen].includes(under) || !valid(career, f)) continue;
    if (f.screen === 'team' && !stillShown(career, f))
      kept.push({ ...f, enlarged: null, holder: null });
    else if (
      f.screen === 'deal' &&
      f.enlarged !== null &&
      !candidate(career, f.role, f.enlarged)
    )
      kept.push({ ...f, enlarged: null });
    else if (f.screen === 'opponents' && fitSheet(career, f.sheet) !== f.sheet)
      kept.push({ ...f, sheet: fitSheet(career, f.sheet) });
    else kept.push(f);
  }
  const read = nav.flow !== null && !career.unread ? null : nav.flow;
  const flow =
    read?.screen === 'paper' && fitSheet(career, read.sheet) !== read.sheet
      ? { ...read, sheet: fitSheet(career, read.sheet) }
      : read;
  const same =
    flow === nav.flow &&
    kept.length === nav.stack.length &&
    kept.every((f, i) => f === nav.stack[i]);
  return same ? world : { career, nav: { ...nav, stack: kept, flow } };
}

export function check(world: World): string[] {
  const { nav } = world;
  const framed = nav.stack.flatMap((f, i) => {
    const under = i === 0 ? null : nav.stack[i - 1].screen;
    return [
      nav.stack.slice(0, i).some((g) => g.screen === f.screen) &&
        `${f.screen} open twice`,
      !PARENT[f.screen].includes(under) &&
        `${f.screen} over ${under ?? 'the lobby'}`,
      f.screen === 'team' &&
        f.enlarged === null &&
        f.holder !== null &&
        'team holds a person with no card enlarged',
    ];
  });
  return [
    nav.flow !== null &&
      nav.stack.length > 0 &&
      'a flow with screens open over the lobby',
    fit(world) !== world && 'screens open that the career no longer supports',
    ...framed,
  ].filter((line): line is string => typeof line === 'string');
}
