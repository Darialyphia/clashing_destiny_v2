import { describe, expect, it } from 'vitest';
import { BOARD_SKINS } from '@game/engine/src/board/board-skins';
import type { AuthSession } from '../src/convex/auth/entities/session.entity';
import { COSMETIC_KINDS } from '../src/convex/cosmetic/cosmetic.constants';
import { Deck, type DeckDoc, type DeckId } from '../src/convex/deck/entities/deck.entity';
import { DeckMapper } from '../src/convex/deck/mappers/deck.mapper';
import { UpdateDeckUseCase } from '../src/convex/deck/usecases/updateDeck.usecase';
import type { GameId } from '../src/convex/game/entities/game.entity';
import { GetGameInfosUseCase } from '../src/convex/game/usecases/getGameInfos.usecase';
import { shopCatalog } from '../src/convex/shop/catalog';
import { SHOP_CATEGORIES } from '../src/convex/shop/shop.constants';
import type { UserId } from '../src/convex/users/entities/user.entity';

const alice = 'alice' as UserId;
const session = { userId: alice } as AuthSession;
const deckId = 'deck' as DeckId;

describe('board offers', () => {
  it('sells every board once', () => {
    const offers = shopCatalog.filter(offer => offer.category === SHOP_CATEGORIES.BOARDS);

    expect(offers.flatMap(offer => offer.contents)).toEqual(
      Object.values(BOARD_SKINS).map(skin => ({
        type: 'cosmetic',
        kind: COSMETIC_KINDS.BOARD_SKIN,
        itemId: skin.id
      }))
    );
  });
});

describe('choosing the board of a deck', () => {
  const setup = (owned: Array<{ kind: string; itemId: string }>) => {
    const saved: any[] = [];
    const useCase = new UpdateDeckUseCase({
      session,
      ownedCosmeticRepo: { getByOwnerId: async () => owned },
      deckRepo: {
        findById: async () =>
          new Deck(deckId, {
            _id: deckId,
            name: 'Deck',
            ownerId: alice,
            boardSkinId: 'bastion',
            cards: []
          } as unknown as DeckDoc),
        save: async (deck: Deck) => {
          saved.push(new DeckMapper().toPersistence(deck));
        }
      }
    } as any);
    const save = (boardSkinId?: string) =>
      useCase.execute({ deckId, name: 'Deck', cards: [], boardSkinId });
    return { save, saved };
  };

  it('saves one the player owns', async () => {
    const { save, saved } = setup([
      { kind: COSMETIC_KINDS.BOARD_SKIN, itemId: 'temple' }
    ]);

    await save('temple');

    expect(saved[0].boardSkinId).toBe('temple');
  });

  it('goes back to the default one when none is given', async () => {
    const { save, saved } = setup([]);

    await save();

    expect(saved[0].boardSkinId).toBeUndefined();
  });

  it('refuses one the player does not own, even with a card skin of the same id', async () => {
    const { save, saved } = setup([{ kind: COSMETIC_KINDS.CARD_SKIN, itemId: 'temple' }]);

    await expect(save('temple')).rejects.toThrow('You do not own this board');

    expect(saved).toEqual([]);
  });
});

describe('the boards of a game', () => {
  it('are the ones of the deck of each player', async () => {
    const decks: Record<string, object> = {
      first: { boardSkinId: 'temple', cards: [] },
      second: { cards: [] }
    };
    const useCase = new GetGameInfosUseCase({
      gameReadRepo: { getById: async () => ({ _id: 'game' }) },
      gamePlayerReadRepo: {
        byGameId: async () => [
          { userId: alice, deckId: 'first' },
          { userId: 'bob', deckId: 'second' }
        ]
      },
      userReadRepo: { getById: async (id: string) => ({ _id: id }) },
      deckReadRepo: { getById: async (id: string) => decks[id] },
      cardReadRepo: { getById: async () => null }
    } as any);

    const { players } = await useCase.execute({ gameId: 'game' as GameId });

    expect(players.map(({ user }) => user.deck.boardSkinId)).toEqual(['temple', null]);
  });
});
