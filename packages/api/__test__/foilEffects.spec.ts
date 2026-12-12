import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_FOIL_EFFECT, FOIL_EFFECTS } from '@game/engine/src/card/foil-effects';
import type { AuthSession } from '../src/convex/auth/entities/session.entity';
import type { CardId } from '../src/convex/card/entities/card.entity';
import { CURRENCY_TYPES } from '../src/convex/currency/currency.constants';
import { Deck, type DeckDoc, type DeckId } from '../src/convex/deck/entities/deck.entity';
import { DeckMapper } from '../src/convex/deck/mappers/deck.mapper';
import { UpdateDeckUseCase } from '../src/convex/deck/usecases/updateDeck.usecase';
import type { GameId } from '../src/convex/game/entities/game.entity';
import { GetGameInfosUseCase } from '../src/convex/game/usecases/getGameInfos.usecase';
import { shopCatalog } from '../src/convex/shop/catalog';
import { SHOP_CATEGORIES } from '../src/convex/shop/shop.constants';
import { PurchaseItemUseCase } from '../src/convex/shop/usecases/purchaseItem.usecase';
import type { UserId } from '../src/convex/users/entities/user.entity';

const alice = 'alice' as UserId;
const session = { userId: alice } as AuthSession;
const deckId = 'deck' as DeckId;
const [foil, otherFoil] = ['card-1', 'card-2'] as CardId[];

const foilEffectOffers = shopCatalog.filter(
  offer => offer.category === SHOP_CATEGORIES.FOIL_EFFECTS
);

describe('foil effect offers', () => {
  it('sells every foil effect once, except the default one that everybody has', () => {
    const sold = foilEffectOffers.flatMap(offer => offer.contents);

    expect(sold).toEqual(
      Object.values(FOIL_EFFECTS)
        .filter(effect => effect !== DEFAULT_FOIL_EFFECT)
        .map(effect => ({ type: 'foilEffect', effectId: effect.id }))
    );
  });

  it('has a different sku for each offer', () => {
    const skus = shopCatalog.map(offer => offer.sku);

    expect(new Set(skus).size).toBe(skus.length);
  });
});

describe('buying a foil effect', () => {
  const setup = (purchasedSkus: string[] = []) => {
    const spend = vi.fn(async () => ({ transactionId: 'tx' }));
    const grant = vi.fn(async () => {});
    const useCase = new PurchaseItemUseCase({
      session,
      currencyService: { spend },
      foilEffectRepo: { grant },
      transactionRepo: {
        getByUserIdAndSource: async () =>
          purchasedSkus.map(sku => ({ metadata: { sku }, createdAt: Date.now() }))
      }
    } as any);
    const buy = () =>
      useCase.execute({
        sku: 'foil_effect_storm',
        currencyType: CURRENCY_TYPES.PREMIUM,
        quantity: 1
      });
    return { spend, grant, buy };
  };

  it('pays its price and gives it to the player', async () => {
    const { spend, grant, buy } = setup();

    await buy();

    expect(spend).toHaveBeenCalledOnce();
    expect(grant).toHaveBeenCalledOnce();
    expect(grant).toHaveBeenCalledWith(alice, 'storm');
  });

  it('is refused, without paying, when the player already bought it', async () => {
    const { spend, grant, buy } = setup(['foil_effect_storm']);

    await expect(buy()).rejects.toThrow();

    expect(spend).not.toHaveBeenCalled();
    expect(grant).not.toHaveBeenCalled();
  });

  it('is still possible after buying another one', async () => {
    const { grant, buy } = setup(['foil_effect_blaze']);

    await buy();

    expect(grant).toHaveBeenCalledOnce();
  });
});

describe('choosing the foil effects of a deck', () => {
  const setup = (ownedIds: string[]) => {
    const saved: any[] = [];
    const useCase = new UpdateDeckUseCase({
      session,
      foilEffectRepo: { getOwnedIds: async () => ownedIds },
      deckRepo: {
        findById: async () =>
          new Deck(deckId, {
            _id: deckId,
            name: 'Old name',
            ownerId: alice,
            foilEffectId: 'blaze',
            cards: []
          } as unknown as DeckDoc),
        save: async (deck: Deck) => {
          saved.push(new DeckMapper().toPersistence(deck));
        }
      }
    } as any);
    const save = (input: {
      foilEffectId?: string;
      cards?: Array<{ cardId: CardId; copies: number; foilEffectId?: string }>;
    }) => useCase.execute({ deckId, name: 'Deck', cards: [], ...input });
    return { save, saved };
  };

  it('saves the one of the deck and those of its cards', async () => {
    const { save, saved } = setup(['storm', 'diamond']);
    const cards = [
      { cardId: foil, copies: 2, foilEffectId: 'diamond' },
      { cardId: otherFoil, copies: 1, foilEffectId: DEFAULT_FOIL_EFFECT.id }
    ];

    await save({ foilEffectId: 'storm', cards });

    expect(saved).toEqual([expect.objectContaining({ foilEffectId: 'storm', cards })]);
  });

  it('goes back to the default one when none is given', async () => {
    const { save, saved } = setup([]);

    await save({});

    expect(saved[0].foilEffectId).toBeUndefined();
  });

  it.each([
    ['the deck', { foilEffectId: 'storm' }],
    ['a card', { cards: [{ cardId: foil, copies: 1, foilEffectId: 'storm' }] }]
  ])('refuses one the player does not own for %s', async (_, input) => {
    const { save, saved } = setup(['blaze']);

    await expect(save(input)).rejects.toThrow('You do not own this foil effect');

    expect(saved).toEqual([]);
  });
});

describe('the foil effects of a game', () => {
  it('gives each card its own foil effect, or the one of the deck', async () => {
    const useCase = new GetGameInfosUseCase({
      gameReadRepo: { getById: async () => ({ _id: 'game' }) },
      gamePlayerReadRepo: { byGameId: async () => [{ userId: alice, deckId }] },
      userReadRepo: { getById: async () => ({ _id: alice }) },
      deckReadRepo: {
        getById: async () => ({
          foilEffectId: 'storm',
          cards: [
            { cardId: foil, copies: 2 },
            { cardId: otherFoil, copies: 1, foilEffectId: 'blaze' }
          ]
        })
      },
      cardReadRepo: {
        getById: async (id: CardId) => ({ blueprintId: id, isFoil: true })
      }
    } as any);

    const { players } = await useCase.execute({ gameId: 'game' as GameId });

    expect(players[0].user.deck.cards.map(card => card.foilEffectId)).toEqual([
      'storm',
      'storm',
      'blaze'
    ]);
  });
});
