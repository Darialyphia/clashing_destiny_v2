import { afterEach, describe, expect, it } from 'vitest';
import { getBoardSkin } from '../../src/board/board-skins';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';
import { deckOf, makeTestMinion } from '../helpers/test-cards';

const minion = makeTestMinion({ id: 'test-board-minion', manaSupply: 0 });

describe('board skins', () => {
  let session: TestSession | null = null;

  afterEach(() => {
    session?.shutdown();
    session = null;
  });

  it('gives the clients the board of each player, none for the default one', async () => {
    session = await TestSession.builder()
      .withBlueprints(minion)
      .withPlayer1Deck(deckOf(minion.id, 3))
      .withPlayer2Deck(deckOf(minion.id, 3))
      .withBoardSkin(TEST_PLAYER_IDS.player1, 'bastion')
      .build();
    const { player1, player2 } = session.game.playerSystem;

    expect(player1.serialize().boardSkinId).toBe('bastion');
    expect(player2.serialize().boardSkinId).toBeNull();
  });

  it('falls back to the default board when the one of a deck no longer exists', () => {
    expect(getBoardSkin('bastion')?.name).toBe('Lyonar Bastion');
    expect(getBoardSkin('withdrawn')).toBeNull();
    expect(getBoardSkin(null)).toBeNull();
  });
});
