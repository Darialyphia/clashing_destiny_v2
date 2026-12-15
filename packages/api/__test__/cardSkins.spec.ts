import { describe, expect, it } from 'vitest';
import { CARD_SKINS, DEFAULT_CARD_SKIN } from '@game/engine/src/card/card-skins';
import type { AuthSession } from '../src/convex/auth/entities/session.entity';
import { COSMETIC_KINDS } from '../src/convex/cosmetic/cosmetic.constants';
import { CURRENCY_TYPES } from '../src/convex/currency/currency.constants';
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

describe('card skin offers', () => {
  const offers = shopCatalog.filter(
    offer => offer.category === SHOP_CATEGORIES.CARD_SKINS
  );

  it('sells every card skin once, except the default one that everybody has', () => {
    expect(offers.flatMap(offer => offer.contents)).toEqual(
      Object.values(CARD_SKINS)
        .filter(skin => skin !== DEFAULT_CARD_SKIN)
        .map(skin => ({
          type: 'cosmetic',
          kind: COSMETIC_KINDS.CARD_SKIN,
          itemId: skin.id
        }))
    );
  });

  it('sells the hollow tree for 500 gems', () => {
    const offer = offers.find(offer => offer.sku === 'card_skin_hollow-tree');

    expect(offer?.price).toEqual([{ currency: CURRENCY_TYPES.PREMIUM, amount: 500 }]);
  });
});

describe('choosing the card skin of a deck', () => {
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
            cardSkinId: 'hollow-tree',
            cards: []
          } as unknown as DeckDoc),
        save: async (deck: Deck) => {
          saved.push(new DeckMapper().toPersistence(deck));
        }
      }
    } as any);
    const save = (cardSkinId?: string) =>
      useCase.execute({ deckId, name: 'Deck', cards: [], cardSkinId });
    return { save, saved };
  };

  it('saves one the player owns', async () => {
    const { save, saved } = setup([
      { kind: COSMETIC_KINDS.CARD_SKIN, itemId: 'hollow-tree' }
    ]);

    await save('hollow-tree');

    expect(saved[0].cardSkinId).toBe('hollow-tree');
  });

  it.each([
    ['none is given', undefined],
    ['the default one is given', DEFAULT_CARD_SKIN.id]
  ])('lets anybody use the default one when %s', async (_, cardSkinId) => {
    const { save, saved } = setup([]);

    await save(cardSkinId);

    expect(saved[0].cardSkinId).toBe(cardSkinId);
  });

  it('refuses one the player does not own, even with a foil effect of the same id', async () => {
    const { save, saved } = setup([
      { kind: COSMETIC_KINDS.FOIL_EFFECT, itemId: 'hollow-tree' }
    ]);

    await expect(save('hollow-tree')).rejects.toThrow('You do not own this card skin');

    expect(saved).toEqual([]);
  });
});

describe('the card skin of a game', () => {
  it('is the one of the deck of each player', async () => {
    const useCase = new GetGameInfosUseCase({
      gameReadRepo: { getById: async () => ({ _id: 'game' }) },
      gamePlayerReadRepo: { byGameId: async () => [{ userId: alice, deckId }] },
      userReadRepo: { getById: async () => ({ _id: alice }) },
      deckReadRepo: { getById: async () => ({ cardSkinId: 'hollow-tree', cards: [] }) },
      cardReadRepo: { getById: async () => null }
    } as any);

    const { players } = await useCase.execute({ gameId: 'game' as GameId });

    expect(players[0].user.deck.cardSkinId).toBe('hollow-tree');
  });
});
