import type { Command } from './commands.ts';
import { SAID } from './guide/said.ts';
import { ownerOf, personOf } from './people.ts';
import type { CareerState } from './state.ts';

const isId = (state: CareerState, id: number): boolean =>
  personOf(state, id) !== null || ownerOf(state, id) !== null;

export function known(state: CareerState, command: Command): boolean {
  switch (command.type) {
    case 'MarkSeen':
      return SAID.has(command.id);
    case 'BuyReport':
    case 'Approach':
    case 'Offer':
    case 'AcceptCounter':
    case 'Release':
      return isId(state, command.person);
    case 'SignSponsor':
      return command.offer < state.teams[command.team].offers.length;
    default:
      return true;
  }
}
