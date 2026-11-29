import { uiLayer } from '../ui/base/page.ts';
import { createDeal } from '../ui/lobby/deal.ts';
import { createLobby } from '../ui/lobby/lobby.ts';
import { createNegotiation } from '../ui/lobby/negotiation.ts';
import { createOffseason } from '../ui/lobby/offseason.ts';
import { createOpponents } from '../ui/lobby/opponents.ts';
import { createPaint } from '../ui/lobby/paint.ts';
import { createPaper } from '../ui/lobby/paper.ts';
import { createPlanet } from '../ui/lobby/planet.ts';
import type { LobbyCalls } from '../ui/lobby/calls.ts';
import { createResult } from '../ui/lobby/result.ts';
import { createSettingsScreen } from '../ui/lobby/settings.ts';
import { createShip } from '../ui/lobby/ship.ts';
import { createSponsors } from '../ui/lobby/sponsors.ts';
import { createTeam } from '../ui/lobby/team.ts';
import type { LobbyRows, SettingsCalls } from '../ui/widgets/settings.ts';

export function createLobbyScreens(
  calls: LobbyCalls,
  settings: SettingsCalls,
  rows: LobbyRows
) {
  const lobby = createLobby(calls);
  const team = createTeam(calls);
  const deal = createDeal(calls);
  const negotiation = createNegotiation(calls);
  const ship = createShip(calls);
  const paint = createPaint(calls);
  const sponsors = createSponsors(calls);
  const planet = createPlanet(calls);
  const opponents = createOpponents(calls);
  const settingsScreen = createSettingsScreen(settings, rows);
  const said = document.createElement('div');
  said.className = 'said-host';
  said.style.cssText =
    'position:absolute;inset:0;pointer-events:none;z-index:3';
  uiLayer().append(said);
  const result = createResult(calls);
  const offseason = createOffseason(calls);
  const paper = createPaper(calls);
  const screens = {
    lobby,
    team,
    deal,
    negotiation,
    ship,
    paint,
    sponsors,
    planet,
    opponents,
    settings: settingsScreen,
    result,
    offseason,
    paper,
  };
  for (const [name, { el }] of Object.entries(screens)) el.dataset.ui = name;
  return { ...screens, said };
}

export type LobbyScreens = ReturnType<typeof createLobbyScreens>;
