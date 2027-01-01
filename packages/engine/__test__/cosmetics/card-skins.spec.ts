import { afterEach, describe, expect, it } from 'vitest';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';
import { deckOf, makeTestMinion } from '../helpers/test-cards';

const minion = makeTestMinion({ id: 'test-skinned-minion', manaSupply: 0 });

describe('card skins', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(minion)
      .withPlayer1Deck(deckOf(minion.id, 3))
      .withPlayer2Deck(deckOf(minion.id, 3))
      .withCardSkin(TEST_PLAYER_IDS.player1, 'hollow-tree')
      .build();
    sessions.push(session);
    return session;
  };

  it('gives every card of a deck the skin of the deck, the default one without any', async () => {
    const { game } = await start();

    const skinsOf = (playerId: string) =>
      game.cardSystem.cards
        .filter(card => card.player.id === playerId)
        .map(card => card.serialize().cardSkinId);

    expect(new Set(skinsOf(TEST_PLAYER_IDS.player1))).toEqual(new Set(['hollow-tree']));
    expect(new Set(skinsOf(TEST_PLAYER_IDS.player2))).toEqual(new Set([null]));
  });

  it('gives the cards a player creates during the game the skin of their deck', async () => {
    const { game } = await start();

    const token = await game.playerSystem.player1.generateCard(minion.id, false);

    expect(token.cardSkinId).toBe('hollow-tree');
  });
});
