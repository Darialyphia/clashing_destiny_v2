import { vi } from 'vitest';
import { Game } from '../../src/game/game';
import { GAME_PHASES } from '../../src/game/game.enums';
import { CARDS_DICTIONARY } from '../../src/card/sets';
import { CARD_KINDS } from '../../src/card/card.enums';

export const REPLAY_PLAYER_IDS = { player1: 'p1', player2: 'p2' } as const;

const buildDeck = () => {
  const blueprints = Object.values(CARDS_DICTIONARY);
  const locations = blueprints.filter(b => b.kind === CARD_KINDS.LOCATION).slice(0, 3);
  const others = blueprints.filter(b => b.collectable && b.kind !== CARD_KINDS.LOCATION);

  return [
    ...Array.from({ length: 40 }, (_, i) => others[i % others.length]),
    ...locations
  ].map(blueprint => ({ blueprintId: blueprint.id, isFoil: false }));
};

// a real game with real decks, so the snapshots carry real patches
export const setupReplayGame = async () => {
  const game = new Game({
    id: 'replay-test',
    rngSeed: 'replay-seed',
    overrides: { cardPool: CARDS_DICTIONARY },
    players: [
      { id: REPLAY_PLAYER_IDS.player1, name: 'Player 1', deck: { cards: buildDeck() } },
      { id: REPLAY_PLAYER_IDS.player2, name: 'Player 2', deck: { cards: buildDeck() } }
    ],
    history: [],
    enableSnapshots: true
  });
  await game.initialize();
  return game;
};

// mulligans, then surrenders once the first turn started.
// Passing would end the turn, whose mulligan pauses the game inside the awaited input
export const playReplayGame = async (game: Game) => {
  // the mulligan starts in a timeout after the game initialized, and pauses the game while players choose
  await vi.waitFor(
    () => {
      if (!game.inputSystem.isPaused) throw new Error('mulligan not started');
    },
    { timeout: 5000 }
  );
  await game.dispatch({
    type: 'chooseCards',
    payload: { playerId: REPLAY_PLAYER_IDS.player1, indices: [0, 1] }
  });
  await game.dispatch({
    type: 'chooseCards',
    payload: { playerId: REPLAY_PLAYER_IDS.player2, indices: [2] }
  });
  // the draw phase resolves after the mulligan without being awaited
  await vi.waitFor(
    () => {
      if (game.gamePhaseSystem.getState() !== GAME_PHASES.MAIN) {
        throw new Error('still drawing');
      }
    },
    { timeout: 5000 }
  );
  await game.dispatch({
    type: 'surrender',
    payload: { playerId: REPLAY_PLAYER_IDS.player1 }
  });
};
