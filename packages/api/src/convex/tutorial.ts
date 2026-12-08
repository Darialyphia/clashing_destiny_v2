import { v } from 'convex/values';
import { mutationWithContainer, queryWithContainer } from './shared/container';
import { GetMissionProgressUseCase } from './tutorial/usecases/getMissionProgress.usecase';
import { CompleteMissionUseCase } from './tutorial/usecases/completeMission.usecase';
import { SkipTutorialUseCase } from './tutorial/usecases/skipTutorial.usecase';

export const missionProgress = queryWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GetMissionProgressUseCase>(
      GetMissionProgressUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});

export const completeMission = mutationWithContainer({
  args: {
    missionId: v.string()
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<CompleteMissionUseCase>(
      CompleteMissionUseCase.INJECTION_KEY
    );

    return usecase.execute({ missionId: args.missionId });
  }
});

export const skipTutorial = mutationWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<SkipTutorialUseCase>(SkipTutorialUseCase.INJECTION_KEY);

    return usecase.execute();
  }
});
