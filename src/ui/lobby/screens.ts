import { uiLayer } from '../base/page.ts';
import { createDeal } from './deal.ts';
import { createLobby } from './lobby.ts';
import { createNegotiation } from './negotiation.ts';
import { createOffseason } from './offseason.ts';
import { createOpponents } from './opponents.ts';
import { createPaint } from './paint.ts';
import { createPaper } from './paper.ts';
import { createPlanet } from './planet.ts';
import type { LobbyCalls } from './calls.ts';
import { createResult } from './result.ts';
import { createSettingsScreen } from './settings.ts';
import { createShip } from './ship.ts';
import { createSponsors } from './sponsors.ts';
import { createTeam } from './team.ts';
import type { LobbyRows, SettingsCalls } from '../widgets/settings.ts';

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
