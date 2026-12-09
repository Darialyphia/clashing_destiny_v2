import { v } from 'convex/values';
import { paginationOptsValidator } from 'convex/server';
import { queryWithContainer } from './shared/container';
import { GetProfileUseCase } from './profile/usecases/getProfile.usecase';
import { GetMatchHistoryUseCase } from './profile/usecases/getMatchHistory.usecase';

export const bySlug = queryWithContainer({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<GetProfileUseCase>(GetProfileUseCase.INJECTION_KEY);

    return usecase.execute({ slug: args.slug });
  }
});

export const matchHistory = queryWithContainer({
  args: { slug: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<GetMatchHistoryUseCase>(
      GetMatchHistoryUseCase.INJECTION_KEY
    );

    return usecase.execute({ slug: args.slug, paginationOpts: args.paginationOpts });
  }
});
