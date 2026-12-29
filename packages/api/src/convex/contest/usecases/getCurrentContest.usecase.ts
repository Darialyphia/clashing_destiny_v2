import type { UseCase } from '../../usecase';
import type { ContestState } from '../contest.constants';
import type { ContestReadRepository } from '../repositories/contest.repository';

export type GetCurrentContestOutput = {
  id: string;
  name: string;
  state: ContestState;
  rewards: string[];
} | null;

export class GetCurrentContestUseCase implements UseCase<never, GetCurrentContestOutput> {
  static INJECTION_KEY = 'getCurrentContestUseCase' as const;

  constructor(private ctx: { contestReadRepo: ContestReadRepository }) {}

  async execute(): Promise<GetCurrentContestOutput> {
    const contest = await this.ctx.contestReadRepo.getCurrent();
    if (!contest) return null;

    return {
      id: contest._id,
      name: contest.name,
      state: contest.state,
      rewards: contest.rewards ?? []
    };
  }
}
