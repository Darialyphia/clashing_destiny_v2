import { describe, expect, it } from 'vitest';
import { collectableCards } from '@game/engine/src/generated/cards';
import type { AuthSession } from '../src/convex/auth/entities/session.entity';
import type { CardRepository } from '../src/convex/card/repositories/card.repository';
import { GrantMissingCardsUseCase } from '../src/convex/card/usecases/grantMissingCards.usecase';
import { GrantMyMissingCardsUseCase } from '../src/convex/card/usecases/grantMyMissingCards.usecase';
import type { FeatureFlagReadRepository } from '../src/convex/featureFlag/repositories/featureFlag.repository';
import type { GiftRepository } from '../src/convex/gift/repositories/gift.repository';
import type { UserId } from '../src/convex/users/entities/user.entity';

type CreatedGift = Parameters<GiftRepository['create']>[0];

const ME = 'me' as UserId;

const setup = ({ isEnabled = true, isLoggedIn = true } = {}) => {
  const owned = new Map<string, number>();
  let unclaimed: CreatedGift[] = [];

  const grantMissingCardsUseCase = new GrantMissingCardsUseCase({
    featureFlagReadRepo: {
      isEnabled: async () => isEnabled
    } as unknown as FeatureFlagReadRepository,
    cardRepo: {
      findIdentical: async (_: UserId, blueprintId: string) =>
        owned.has(blueprintId) ? { copiesOwned: { value: owned.get(blueprintId) } } : null
    } as unknown as CardRepository,
    giftRepo: {
      getUnclaimedByReceiverId: async (userId: UserId) =>
        unclaimed.filter(gift => gift.receiverId === userId),
      create: async (gift: CreatedGift) => {
        unclaimed.push(gift);
      }
    } as unknown as GiftRepository
  });
  const usecase = new GrantMyMissingCardsUseCase({
    session: isLoggedIn ? ({ userId: ME } as AuthSession) : null,
    grantMissingCardsUseCase
  });

  return {
    owned,
    gifts: () => unclaimed,
    openGifts: () => {
      for (const content of unclaimed.flatMap(gift => gift.contents)) {
        if (content.kind !== 'CARDS') continue;
        for (const { blueprintId, amount } of content.cards) {
          owned.set(blueprintId, (owned.get(blueprintId) ?? 0) + amount);
        }
      }
      unclaimed = [];
    },
    grant: () => usecase.execute()
  };
};

describe('granting missing cards', () => {
  it('gives the player every collectable card', async () => {
    const { grant, gifts } = setup();

    const { grantedCards } = await grant();

    expect(grantedCards.map(card => card.blueprintId).sort()).toEqual(
      Object.values(collectableCards).sort()
    );
    expect(gifts()).toHaveLength(1);
    expect(gifts()[0].receiverId).toBe(ME);
  });

  it('only gives the copies that are missing', async () => {
    const { grant, openGifts, owned } = setup();
    await grant();
    openGifts();
    const [first, second] = Object.values(collectableCards);
    const copies = owned.get(first)!;
    owned.set(first, copies - 1);
    owned.delete(second);

    const { grantedCards } = await grant();

    expect(grantedCards).toHaveLength(2);
    expect(grantedCards).toContainEqual({ blueprintId: first, copies: 1 });
  });

  it('counts the cards of the gifts that are still to open', async () => {
    const { grant, gifts } = setup();
    await grant();

    expect((await grant()).grantedCards).toEqual([]);
    expect(gifts()).toHaveLength(1);
  });

  it('is refused while the flag is off', async () => {
    const { grant, gifts } = setup({ isEnabled: false });

    await expect(grant()).rejects.toThrow('not available');
    expect(gifts()).toHaveLength(0);
  });

  it('is refused without a session', async () => {
    await expect(setup({ isLoggedIn: false }).grant()).rejects.toThrow('Unauthorized');
  });
});
