import { describe, expect, it } from 'vitest';
import type { AuthSession } from '../src/convex/auth/entities/session.entity';
import { Deck, type DeckDoc, type DeckId } from '../src/convex/deck/entities/deck.entity';
import { UpdateDeckUseCase } from '../src/convex/deck/usecases/updateDeck.usecase';
import type { UserId } from '../src/convex/users/entities/user.entity';

const alice = 'alice' as UserId;
const deckId = 'deck' as DeckId;

const setup = (
  owned: Array<{ blueprintId: string; isFoil: boolean }>,
  currentCover?: string
) => {
  const saved: Array<string | undefined> = [];
  const useCase = new UpdateDeckUseCase({
    session: { userId: alice } as AuthSession,
    cardRepo: {
      findIdentical: async (ownerId: UserId, blueprintId: string, isFoil: boolean) =>
        (ownerId === alice &&
          owned.find(
            card => card.blueprintId === blueprintId && card.isFoil === isFoil
          )) ||
        null
    },
    deckRepo: {
      findById: async () =>
        new Deck(deckId, {
          _id: deckId,
          name: 'Deck',
          ownerId: alice,
          coverBlueprintId: currentCover,
          cards: []
        } as unknown as DeckDoc),
      save: async (deck: Deck) => {
        saved.push(deck.coverBlueprintId);
      }
    }
  } as any);
  const save = (coverBlueprintId?: string) =>
    useCase.execute({ deckId, name: 'Deck', cards: [], coverBlueprintId });
  return { save, saved };
};

describe('the cover of a deck', () => {
  it.each([false, true])(
    'can be a card that is not in the deck, once the player owns it (foil: %s)',
    async isFoil => {
      const { save, saved } = setup([{ blueprintId: 'kaleos-xaan', isFoil }]);

      await save('kaleos-xaan');

      expect(saved).toEqual(['kaleos-xaan']);
    }
  );

  it('can not be a card the player does not own', async () => {
    const { save, saved } = setup([{ blueprintId: 'kaleos-xaan', isFoil: false }]);

    await expect(save('argeon-highmane')).rejects.toThrow('You do not own the card');

    expect(saved).toEqual([]);
  });

  it('can always go back to the one of the faction', async () => {
    const { save, saved } = setup([], 'kaleos-xaan');

    await save(undefined);

    expect(saved).toEqual([undefined]);
  });

  it('stays once the player no longer owns the card, without blocking the other changes', async () => {
    const { save, saved } = setup([], 'kaleos-xaan');

    await save('kaleos-xaan');

    expect(saved).toEqual(['kaleos-xaan']);
  });
});
