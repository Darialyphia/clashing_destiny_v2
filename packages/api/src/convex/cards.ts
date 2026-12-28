import { v } from 'convex/values';
import { GetMyCollectionUseCase } from './card/usecases/getMyCollection.usecase';
import {
  internalMutationWithContainer,
  mutationWithContainer,
  queryWithContainer
} from './shared/container';
import { GrantMissingCardsUseCase } from './card/usecases/grantMissingCards.usecase';
import { GrantMyMissingCardsUseCase } from './card/usecases/grantMyMissingCards.usecase';
import { GetUnopenedPacksUseCase } from './card/usecases/getUnopenedPacks.usecase';
import { PurchaseBoosterPacksUseCase } from './card/usecases/purchaseBoosterPacks.usecase';
import { OpenBoosterPackUseCase } from './card/usecases/openBoosterPack.usecase';
import { RerollBoosterPackCardUseCase } from './card/usecases/rerollBoosterPackCard.usecase';
import { GetBoosterPackRatesUseCase } from './card/usecases/getBoosterPackRates.usecase';
import { CraftCardUseCase } from './card/usecases/craftCard.usecase';
import { CraftMissingCardsUseCase } from './card/usecases/craftMissingCards.usecase';
import { DecraftCardUseCase } from './card/usecases/decraftCard.usecase';
import { DecraftExtraCardsUseCase } from './card/usecases/decraftExtraCards.usecase';
import { UpgradeToFoilUseCase } from './card/usecases/upgradeToFoil.usecase';

export const myCollection = queryWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GetMyCollectionUseCase>(
      GetMyCollectionUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});

export const grantMissing = internalMutationWithContainer({
  args: {
    userId: v.id('users')
  },
  handler: async (ctx, input) => {
    const usecase = ctx.resolve<GrantMissingCardsUseCase>(
      GrantMissingCardsUseCase.INJECTION_KEY
    );

    return usecase.execute({ userId: input.userId });
  }
});

export const grantMyMissing = mutationWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GrantMyMissingCardsUseCase>(
      GrantMyMissingCardsUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});

export const unopenedPacks = queryWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GetUnopenedPacksUseCase>(
      GetUnopenedPacksUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});

export const packRates = queryWithContainer({
  args: {
    packType: v.string()
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<GetBoosterPackRatesUseCase>(
      GetBoosterPackRatesUseCase.INJECTION_KEY
    );

    return usecase.execute({ packType: args.packType });
  }
});

export const purchasePacks = mutationWithContainer({
  args: {
    packType: v.string(),
    quantity: v.number()
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<PurchaseBoosterPacksUseCase>(
      PurchaseBoosterPacksUseCase.INJECTION_KEY
    );

    return usecase.execute({
      packType: args.packType,
      quantity: args.quantity
    });
  }
});

export const openPack = mutationWithContainer({
  args: {
    packId: v.id('boosterPacks')
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<OpenBoosterPackUseCase>(
      OpenBoosterPackUseCase.INJECTION_KEY
    );

    return usecase.execute({
      packId: args.packId
    });
  }
});

export const rerollPackCard = mutationWithContainer({
  args: {
    packId: v.id('boosterPacks'),
    slot: v.number()
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<RerollBoosterPackCardUseCase>(
      RerollBoosterPackCardUseCase.INJECTION_KEY
    );

    return usecase.execute({
      packId: args.packId,
      slot: args.slot
    });
  }
});

export const craft = mutationWithContainer({
  args: {
    blueprintId: v.string(),
    isFoil: v.boolean()
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<CraftCardUseCase>(CraftCardUseCase.INJECTION_KEY);

    return usecase.execute({
      blueprintId: args.blueprintId,
      isFoil: args.isFoil
    });
  }
});

export const craftMissing = mutationWithContainer({
  args: {
    cards: v.array(
      v.object({
        blueprintId: v.string(),
        copies: v.number()
      })
    )
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<CraftMissingCardsUseCase>(
      CraftMissingCardsUseCase.INJECTION_KEY
    );

    return usecase.execute({ cards: args.cards });
  }
});

export const decraft = mutationWithContainer({
  args: {
    cardId: v.id('cards'),
    amount: v.number()
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<DecraftCardUseCase>(DecraftCardUseCase.INJECTION_KEY);

    return usecase.execute({
      cardId: args.cardId,
      amount: args.amount
    });
  }
});

export const decraftExtraCards = mutationWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<DecraftExtraCardsUseCase>(
      DecraftExtraCardsUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});

export const upgradeCardToFoil = mutationWithContainer({
  args: {
    cardId: v.id('cards')
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<UpgradeToFoilUseCase>(UpgradeToFoilUseCase.INJECTION_KEY);

    return usecase.execute({
      cardId: args.cardId
    });
  }
});
