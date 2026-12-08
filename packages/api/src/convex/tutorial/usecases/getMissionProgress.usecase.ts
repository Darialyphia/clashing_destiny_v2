import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { CompletedMissionReadRepository } from '../repositories/completedMission.repository';

export type GetMissionProgressOutput = {
  completedMissionIds: string[];
};

export class GetMissionProgressUseCase
  implements UseCase<never, GetMissionProgressOutput>
{
  static INJECTION_KEY = 'getMissionProgressUseCase' as const;

  constructor(
    private ctx: {
      completedMissionReadRepo: CompletedMissionReadRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(): Promise<GetMissionProgressOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const docs = await this.ctx.completedMissionReadRepo.getByUserId(session.userId);

    return { completedMissionIds: docs.map(doc => doc.missionId) };
  }
}
