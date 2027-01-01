import { CreateDeckUseCase } from './deck/usecases/createDeck.usecase';
import { GetDecksUseCase } from './deck/usecases/getDecks.usecase';
import { GrantPremadeDeckUseCase } from './deck/usecases/grantPremadeDeck';
import { GrantStarterDecksUseCase } from './deck/usecases/grantStarterDecks.usecase';
import { UpdateDeckUseCase } from './deck/usecases/updateDeck.usecase';
import {
  internalMutationWithContainer,
  mutationWithContainer,
  queryWithContainer
} from './shared/container';
import { v } from 'convex/values';
import { DeleteDeckUseCase } from './deck/usecases/deleteDeck.usecase';
import { DECK_FACTION_VALIDATOR } from './deck/deck.schemas';

export const list = queryWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GetDecksUseCase>(GetDecksUseCase.INJECTION_KEY);

    return usecase.execute();
  }
});

export const grantPremadeDeck = internalMutationWithContainer({
  args: {
    userId: v.id('users'),
    premadeDeckId: v.string()
  },
  handler: async (ctx, arg) => {
    const usecase = ctx.resolve<GrantPremadeDeckUseCase>(
      GrantPremadeDeckUseCase.INJECTION_KEY
    );

    return usecase.execute({
      userId: arg.userId,
      premadeDeckId: arg.premadeDeckId
    });
  }
});

export const grantStarterDecks = internalMutationWithContainer({
  args: {
    userId: v.id('users')
  },
  handler: async (ctx, arg) => {
    const usecase = ctx.resolve<GrantStarterDecksUseCase>(
      GrantStarterDecksUseCase.INJECTION_KEY
    );

    return usecase.execute({ userId: arg.userId });
  }
});

export const create = mutationWithContainer({
  args: {
    factionId: DECK_FACTION_VALIDATOR,
    // set when the deck is imported from a deck code
    name: v.optional(v.string()),
    cards: v.optional(
      v.array(
        v.object({
          cardId: v.id('cards'),
          copies: v.number()
        })
      )
    )
  },
  handler: async (ctx, arg) => {
    const usecase = ctx.resolve<CreateDeckUseCase>(CreateDeckUseCase.INJECTION_KEY);

    return usecase.execute({
      factionId: arg.factionId,
      name: arg.name,
      cards: arg.cards
    });
  }
});

export const update = mutationWithContainer({
  args: {
    deckId: v.id('decks'),
    name: v.string(),
    foilEffectId: v.optional(v.string()),
    coverBlueprintId: v.optional(v.string()),
    cardSkinId: v.optional(v.string()),
    boardSkinId: v.optional(v.string()),
    cards: v.array(
      v.object({
        cardId: v.id('cards'),
        copies: v.number(),
        foilEffectId: v.optional(v.string())
      })
    )
  },
  handler: async (ctx, arg) => {
    const usecase = ctx.resolve<UpdateDeckUseCase>(UpdateDeckUseCase.INJECTION_KEY);

    return usecase.execute({
      deckId: arg.deckId,
      name: arg.name,
      foilEffectId: arg.foilEffectId,
      coverBlueprintId: arg.coverBlueprintId,
      cardSkinId: arg.cardSkinId,
      boardSkinId: arg.boardSkinId,
      cards: arg.cards
    });
  }
});

export const destroy = mutationWithContainer({
  args: {
    deckId: v.id('decks')
  },
  handler: async (ctx, arg) => {
    const usecase = ctx.resolve<DeleteDeckUseCase>(DeleteDeckUseCase.INJECTION_KEY);

    return usecase.execute({
      deckId: arg.deckId
    });
  }
});
