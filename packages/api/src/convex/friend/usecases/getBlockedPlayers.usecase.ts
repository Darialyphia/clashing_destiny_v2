import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import type { UserReadRepository } from '../../users/repositories/user.repository';
import type { PlayerBlockReadRepository } from '../repositories/playerBlock.repository';

// most recently blocked first
export type GetBlockedPlayersOutput = {
  id: UserId;
  username: string;
  slug: string;
}[];

export class GetBlockedPlayersUseCase implements UseCase<never, GetBlockedPlayersOutput> {
  static INJECTION_KEY = 'getBlockedPlayersUseCase' as const;

  constructor(
    private ctx: {
      playerBlockReadRepo: PlayerBlockReadRepository;
      userReadRepo: UserReadRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(): Promise<GetBlockedPlayersOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const blocks = await this.ctx.playerBlockReadRepo.getByBlockerId(session.userId);
    const users = await Promise.all(
      blocks.map(block => this.ctx.userReadRepo.getById(block.blockedId))
    );

    return users
      .filter(user => user !== null)
      .filter(user => user.deletedAt === undefined)
      .map(user => ({ id: user._id, username: user.username, slug: user.slug }));
  }
}
