import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { CompletedMissionRepository } from '../repositories/completedMission.repository';
import { isTutorialMissionId } from '../tutorial.constants';

export type CompleteMissionInput = {
  missionId: string;
};

export type CompleteMissionOutput = {
  success: boolean;
};

/**
 * Records a mission as done for the current account, whether it was won or skipped.
 * Recording a mission twice keeps the first completion.
 */
export class CompleteMissionUseCase
  implements UseCase<CompleteMissionInput, CompleteMissionOutput>
{
  static INJECTION_KEY = 'completeMissionUseCase' as const;

  constructor(
    private ctx: {
      completedMissionRepo: CompletedMissionRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: CompleteMissionInput): Promise<CompleteMissionOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    if (!isTutorialMissionId(input.missionId)) {
      throw new AppError('Unknown mission');
    }

    const existing = await this.ctx.completedMissionRepo.getByUserIdAndMissionId(
      session.userId,
      input.missionId
    );
    if (!existing) {
      await this.ctx.completedMissionRepo.create({
        userId: session.userId,
        missionId: input.missionId
      });
    }

    return { success: true };
  }
}
