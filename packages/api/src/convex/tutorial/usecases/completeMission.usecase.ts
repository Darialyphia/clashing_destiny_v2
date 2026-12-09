import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { TutorialProgressRepository } from '../repositories/tutorialProgress.repository';
import { isTutorialMissionId } from '../tutorial.constants';

export type CompleteMissionInput = {
  missionId: string;
};

export type CompleteMissionOutput = {
  success: boolean;
};

/**
 * Records a mission as done for the current account, whether it was won or skipped.
 * Recording a mission twice has no effect.
 */
export class CompleteMissionUseCase
  implements UseCase<CompleteMissionInput, CompleteMissionOutput>
{
  static INJECTION_KEY = 'completeMissionUseCase' as const;

  constructor(
    private ctx: {
      tutorialProgressRepo: TutorialProgressRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: CompleteMissionInput): Promise<CompleteMissionOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    if (!isTutorialMissionId(input.missionId)) {
      throw new AppError('Unknown mission');
    }

    await this.ctx.tutorialProgressRepo.addCompletedMissions(session.userId, [
      input.missionId
    ]);

    return { success: true };
  }
}
