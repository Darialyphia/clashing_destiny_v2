import { describe, expect, it } from 'vitest';
import type { AuthSession } from '../src/convex/auth/entities/session.entity';
import type { CardRepository } from '../src/convex/card/repositories/card.repository';
import type { CraftCardUseCase } from '../src/convex/card/usecases/craftCard.usecase';
import { CraftMissingCardsUseCase } from '../src/convex/card/usecases/craftMissingCards.usecase';
import type { UserId } from '../src/convex/users/entities/user.entity';

const ME = 'me' as UserId;
const COST = 20;

const setup = ({ shards = 1000, isLoggedIn = true } = {}) => {
  const collection: Array<{ blueprintId: string; isFoil: boolean; copies: number }> = [];
  const crafted: string[] = [];
  let balance = shards;

  const usecase = new CraftMissingCardsUseCase({
    session: isLoggedIn ? ({ userId: ME } as AuthSession) : null,
    cardRepo: {
      findByOwnerId: async () =>
        collection.map(({ blueprintId, copies }) => ({
          blueprintId,
          copiesOwned: { value: copies }
        }))
    } as unknown as CardRepository,
    craftCardUseCase: {
      execute: async ({
        blueprintId,
        isFoil
      }: {
        blueprintId: string;
        isFoil: boolean;
      }) => {
        if (balance < COST) throw new Error('Insufficient shards');
        balance -= COST;
        crafted.push(blueprintId);
        collection.push({ blueprintId, isFoil, copies: 1 });
        return { cardId: blueprintId, craftingShardsCost: COST };
      }
    } as unknown as CraftCardUseCase
  });

  return {
    collection,
    crafted,
    craft: (cards: Array<{ blueprintId: string; copies: number }>) =>
      usecase.execute({ cards })
  };
};

describe('crafting missing cards', () => {
  it('only crafts the copies that are missing, foil copies counted', async () => {
    const { collection, crafted, craft } = setup();
    collection.push(
      { blueprintId: 'a', isFoil: false, copies: 1 },
      { blueprintId: 'b', isFoil: false, copies: 1 },
      { blueprintId: 'b', isFoil: true, copies: 1 }
    );

    const output = await craft([
      { blueprintId: 'a', copies: 2 },
      { blueprintId: 'b', copies: 2 },
      { blueprintId: 'c', copies: 2 }
    ]);

    expect(crafted).toEqual(['a', 'c', 'c']);
    expect(output).toEqual({ craftedCopies: 3, craftingShardsCost: 3 * COST });
  });

  it('does not craft twice when asked twice', async () => {
    const { crafted, craft } = setup();
    const cards = [
      { blueprintId: 'a', copies: 2 },
      { blueprintId: 'a', copies: 2 }
    ];
    await craft(cards);

    expect((await craft(cards)).craftedCopies).toBe(0);
    expect(crafted).toHaveLength(2);
  });

  it('fails when the shards run out, for the mutation to be undone', async () => {
    const { craft } = setup({ shards: COST });

    await expect(craft([{ blueprintId: 'a', copies: 2 }])).rejects.toThrow(
      'Insufficient shards'
    );
  });

  it('is refused without a session', async () => {
    const { craft } = setup({ isLoggedIn: false });

    await expect(craft([{ blueprintId: 'a', copies: 1 }])).rejects.toThrow(
      'Unauthorized'
    );
  });
});
