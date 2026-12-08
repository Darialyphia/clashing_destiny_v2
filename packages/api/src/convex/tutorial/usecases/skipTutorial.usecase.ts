import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { CompletedMissionRepository } from '../repositories/completedMission.repository';
import { TUTORIAL_MISSION_IDS } from '../tutorial.constants';

export type SkipTutorialOutput = {
  success: boolean;
};

/**
 * Records every mission not done yet as done for the current account, ending onboarding.
 */
export class SkipTutorialUseCase implements UseCase<never, SkipTutorialOutput> {
  static INJECTION_KEY = 'skipTutorialUseCase' as const;

  constructor(
    private ctx: {
      completedMissionRepo: CompletedMissionRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(): Promise<SkipTutorialOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    for (const missionId of TUTORIAL_MISSION_IDS) {
      const existing = await this.ctx.completedMissionRepo.getByUserIdAndMissionId(
        session.userId,
        missionId
      );
      if (!existing) {
        await this.ctx.completedMissionRepo.create({ userId: session.userId, missionId });
      }
    }

    return { success: true };
  }
}
