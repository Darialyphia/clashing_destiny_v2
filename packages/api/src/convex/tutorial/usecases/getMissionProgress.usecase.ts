import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { TutorialProgressReadRepository } from '../repositories/tutorialProgress.repository';

export type GetMissionProgressOutput = {
  completedMissionIds: string[];
};

export class GetMissionProgressUseCase
  implements UseCase<never, GetMissionProgressOutput>
{
  static INJECTION_KEY = 'getMissionProgressUseCase' as const;

  constructor(
    private ctx: {
      tutorialProgressReadRepo: TutorialProgressReadRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(): Promise<GetMissionProgressOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const progress = await this.ctx.tutorialProgressReadRepo.getByUserId(session.userId);

    return { completedMissionIds: progress?.completedMissionIds ?? [] };
  }
}
