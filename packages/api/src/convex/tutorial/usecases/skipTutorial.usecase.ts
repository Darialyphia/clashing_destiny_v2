import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { TutorialProgressRepository } from '../repositories/tutorialProgress.repository';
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
      tutorialProgressRepo: TutorialProgressRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(): Promise<SkipTutorialOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    await this.ctx.tutorialProgressRepo.addCompletedMissions(
      session.userId,
      TUTORIAL_MISSION_IDS
    );

    return { success: true };
  }
}
