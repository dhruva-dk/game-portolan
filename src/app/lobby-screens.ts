import { uiLayer } from '../ui/base/page.ts';
import { createDeal } from '../ui/lobby/deal.ts';
import { createLobby } from '../ui/lobby/lobby.ts';
import { createNegotiation } from '../ui/lobby/negotiation.ts';
import { createOffseason } from '../ui/lobby/offseason.ts';
import { createOpponents } from '../ui/lobby/opponents.ts';
import { createPaint } from '../ui/lobby/paint.ts';
import { createPaper } from '../ui/lobby/paper.ts';
import { createPlanet } from '../ui/lobby/planet.ts';
import type { LobbyPort } from '../ui/lobby/port.ts';
import { createResult } from '../ui/lobby/result.ts';
import { createSettingsScreen } from '../ui/lobby/settings.ts';
import { createShip } from '../ui/lobby/ship.ts';
import { createSponsors } from '../ui/lobby/sponsors.ts';
import { createTeam } from '../ui/lobby/team.ts';
import type { LobbyRows, SettingsPort } from '../ui/widgets/settings.ts';

export function createLobbyScreens(
  port: LobbyPort,
  settings: SettingsPort,
  rows: LobbyRows
) {
  const lobby = createLobby(port);
  const team = createTeam(port);
  const deal = createDeal(port);
  const negotiation = createNegotiation(port);
  const ship = createShip(port);
  const paint = createPaint(port);
  const sponsors = createSponsors(port);
  const planet = createPlanet(port);
  const opponents = createOpponents(port);
  const settingsScreen = createSettingsScreen(settings, rows);
  const said = document.createElement('div');
  said.className = 'said-host';
  said.style.cssText =
    'position:absolute;inset:0;pointer-events:none;z-index:3';
  uiLayer().append(said);
  const result = createResult(port);
  const offseason = createOffseason(port);
  const paper = createPaper(port);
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
