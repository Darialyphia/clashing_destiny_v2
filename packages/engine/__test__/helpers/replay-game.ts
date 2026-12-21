import { Game, type GameOptions } from '../../src/game/game';
import type { SerializedInput } from '../../src/input/input-system';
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
export const replayGameOptions = (history: SerializedInput[] = []): GameOptions => ({
  id: 'replay-test',
  rngSeed: 'replay-seed',
  overrides: { cardPool: CARDS_DICTIONARY },
  players: [
    { id: REPLAY_PLAYER_IDS.player1, name: 'Player 1', deck: { cards: buildDeck() } },
    { id: REPLAY_PLAYER_IDS.player2, name: 'Player 2', deck: { cards: buildDeck() } }
  ],
  history,
  enableSnapshots: true
});

export const setupReplayGame = async () => {
  const game = new Game(replayGameOptions());
  await game.initialize();
  return game;
};

// mulligans, then surrenders once the first turn started.
// Passing would end the turn, whose mulligan pauses the game inside the awaited input
export const playReplayGame = async (game: Game) => {
  // the game initialized waiting for the opening mulligan
  await game.inputSystem.dispatchAndSettle({
    type: 'chooseCards',
    payload: { playerId: REPLAY_PLAYER_IDS.player1, indices: [0, 1] }
  });
  // settles once the draw phase resolved, in the main phase
  await game.inputSystem.dispatchAndSettle({
    type: 'chooseCards',
    payload: { playerId: REPLAY_PLAYER_IDS.player2, indices: [2] }
  });
  await game.dispatch({
    type: 'surrender',
    payload: { playerId: REPLAY_PLAYER_IDS.player1 }
  });
};
