import { v } from 'convex/values';
import { GetFeatureFlagUseCase } from './featureFlag/usecases/getFeatureFlag.usecase';
import { queryWithContainer } from './shared/container';

export const get = queryWithContainer({
  args: {
    key: v.string()
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<GetFeatureFlagUseCase>(
      GetFeatureFlagUseCase.INJECTION_KEY
    );

    return usecase.execute({ key: args.key });
  }
});
