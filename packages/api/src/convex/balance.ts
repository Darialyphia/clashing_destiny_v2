import { v } from 'convex/values';
import { CARD_SNAPSHOT_VALIDATOR } from './balance/balance.schemas';
import { GetRecentCardChangesUseCase } from './balance/usecases/getRecentCardChanges.usecase';
import { RecordCardsUseCase } from './balance/usecases/recordCards.usecase';
import { internalMutationWithContainer, queryWithContainer } from './shared/container';

export const recentCardChanges = queryWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GetRecentCardChangesUseCase>(
      GetRecentCardChangesUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});

/** Called on every deploy, see scripts/record-cards.ts */
export const recordCards = internalMutationWithContainer({
  args: {
    cards: v.array(v.object({ cardId: v.string(), snapshot: CARD_SNAPSHOT_VALIDATOR }))
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<RecordCardsUseCase>(RecordCardsUseCase.INJECTION_KEY);

    await usecase.execute(args);
  }
});
