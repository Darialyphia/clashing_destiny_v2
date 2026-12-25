import { afterEach, describe, expect, it, vi } from 'vitest';
import type { JSONValue } from '@game/shared';
import { Game } from '../../src/game/game';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { SerializedInput } from '../../src/input/input-system';
import { makeSandboxGameOptions } from '../../src/game/sandbox';

const MINION = 'tutorial-windblade-adept';
const LOCATION = 'tutorial-silverguard-outpost';

const deck = () => [
  ...Array.from({ length: 20 }, () => ({ blueprintId: MINION, isFoil: false })),
  { blueprintId: LOCATION, isFoil: false }
];

const sandboxOptions = () =>
  makeSandboxGameOptions({
    rngSeed: 'sandbox-replay',
    players: [
      { id: 'p1', name: 'Player 1', deck: { cards: deck() } },
      { id: 'p2', name: 'Player 2', deck: { cards: deck() } }
    ]
  });

const stateOf = async (game: Game) => {
  await game.snapshotSystem.takeSnapshot();
  const snapshot = game.snapshotSystem.getLatestOmniscientSnapshot();
  return snapshot.kind === 'state' ? snapshot.state : null;
};

describe('sandbox', () => {
  const games: Game[] = [];

  afterEach(() => {
    for (const game of games.splice(0)) game.shutdown();
  });

  const startGame = async (options = sandboxOptions()) => {
    const game = new Game(options);
    games.push(game);
    await game.initialize();
    return game;
  };

  // dispatches an input and waits until the game has recorded it
  const act = async (game: Game, input: SerializedInput) => {
    const historyLength = game.inputSystem.serialize().length;
    await game.dispatch(input);
    await vi.waitFor(() =>
      expect(game.inputSystem.serialize().length).toBeGreaterThan(historyLength)
    );
  };

  const edit = (
    game: Game,
    scriptId: string,
    args: Record<string, JSONValue>,
    playerId = 'p1'
  ) => act(game, { type: 'runScript', payload: { playerId, scriptId, args } });

  it('replaying the history of a session of edits and moves gives the same board, at any step', async () => {
    const game = await startGame();
    const newestCard = () => game.cardSystem.cards.at(-1)!;

    // an edit during the opening mulligan, then the mulligan itself
    await vi.waitFor(() =>
      expect(game.interaction.getState()).toBe(INTERACTION_STATES.CHOOSING_CARDS)
    );
    await edit(game, 'addCardToHand', { playerId: 'p2', blueprintId: MINION }, 'p2');
    const p2Gift = newestCard();
    await act(game, { type: 'chooseCards', payload: { playerId: 'p1', indices: [0] } });
    await act(game, { type: 'chooseCards', payload: { playerId: 'p2', indices: [] } });
    await vi.waitFor(() =>
      expect(game.gamePhaseSystem.getState()).toBe(GAME_PHASES.MAIN)
    );

    await edit(game, 'addCardToHand', { playerId: 'p1', blueprintId: MINION });
    const p1Gift = newestCard();
    await edit(game, 'addCardToDeck', {
      playerId: 'p1',
      blueprintId: MINION,
      position: 'top'
    });
    const topOfDeck = newestCard();
    await edit(game, 'addCardToDiscardPile', { playerId: 'p2', blueprintId: MINION });
    const discarded = newestCard();
    await edit(game, 'drawCards', { playerId: 'p1', amount: 1 });
    await edit(game, 'setMana', { playerId: 'p1', amount: 0 });
    await edit(game, 'refillMana', { playerId: 'p1' });
    await edit(game, 'setLocation', {
      zone: CARD_LOCATIONS.LEFT_BATTLEFIELD,
      blueprintId: 'the-amber-pass'
    });

    // every edit landed, so the replays below compare boards that the edits changed
    expect(p2Gift.location).toBe(CARD_LOCATIONS.HAND);
    expect(p1Gift.location).toBe(CARD_LOCATIONS.HAND);
    // added on top of the deck, then drawn
    expect(topOfDeck.location).toBe(CARD_LOCATIONS.HAND);
    expect(discarded.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    expect(game.playerSystem.player1.mana).toBeGreaterThan(0);
    expect(
      game.playerSystem.player1.boardSide.leftBattlefield.sharedLocationCard?.blueprintId
    ).toBe('the-amber-pass');
    const historyAfterEdits = game.inputSystem.serialize();
    const stateAfterEdits = await stateOf(game);

    const mover = game.turnSystem.initiativePlayer;
    await edit(game, 'summonMinion', {
      playerId: mover.id,
      blueprintId: MINION,
      spaceId: mover.boardSide.base[0].id,
      exhausted: false
    });
    const summoned = mover.boardSide.base[0].card!;
    await act(game, {
      type: 'move',
      payload: {
        playerId: mover.id,
        cardId: summoned.id,
        zone: CARD_LOCATIONS.LEFT_BATTLEFIELD,
        index: 0
      }
    });
    expect(summoned.location).toBe(CARD_LOCATIONS.LEFT_BATTLEFIELD);
    const history = game.inputSystem.serialize();
    expect(history.filter(input => input.type === 'runScript')).toHaveLength(9);

    // the sandbox rewinds the same way: a new game from its options and a slice of its history
    const rewound = await startGame({ ...game.options, history: historyAfterEdits });
    await vi.waitFor(async () => expect(await stateOf(rewound)).toEqual(stateAfterEdits));

    const replay = await startGame({ ...game.options, history });
    await vi.waitFor(() => expect(replay.inputSystem.serialize()).toEqual(history));
    const original = await stateOf(game);
    expect(original).not.toEqual(stateAfterEdits);
    await vi.waitFor(async () => expect(await stateOf(replay)).toEqual(original));
  });
});
