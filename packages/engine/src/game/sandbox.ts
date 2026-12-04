import { CARDS_DICTIONARY } from '../card/sets';
import type { GameOptions } from './game';

/**
 * The sandbox game: every card is available, and scripted inputs are on, so every sandbox edit
 * is a runScript in the input history and a session can be replayed from it.
 */
export const makeSandboxGameOptions = (
  options: Pick<GameOptions, 'players' | 'rngSeed'>
): GameOptions => ({
  id: 'sandbox',
  rngSeed: options.rngSeed,
  history: [],
  overrides: {
    cardPool: CARDS_DICTIONARY,
    config: { ALLOW_SCRIPTED_INPUTS: true }
  },
  players: options.players,
  enableSnapshots: true
});
