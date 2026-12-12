import { GetMyCosmeticsUseCase } from './cosmetic/usecases/getMyCosmetics.usecase';
import { queryWithContainer } from './shared/container';

export const mine = queryWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GetMyCosmeticsUseCase>(
      GetMyCosmeticsUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});
