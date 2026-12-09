import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { FriendRequestReadRepository } from '../../friend/repositories/friendRequest.repository';
import type { GamePlayerReadRepository } from '../../game/repositories/gamePlayer.repository';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import type { UserReadRepository } from '../../users/repositories/user.repository';
import { AppError } from '../../utils/error';
import { canSeeMatchHistory } from '../profile.guards';
import { computeProfileStats, type ProfileStats } from '../profileStats';

export type GetProfileInput = {
  slug: string;
};

export type GetProfileOutput = {
  id: UserId;
  username: string;
  slug: string;
  mmr: number;
  // over every finished game, whatever its type
  stats: ProfileStats;
  canSeeMatchHistory: boolean;
};

export class GetProfileUseCase implements UseCase<GetProfileInput, GetProfileOutput> {
  static INJECTION_KEY = 'getProfileUseCase' as const;

  constructor(
    private ctx: {
      userReadRepo: UserReadRepository;
      gamePlayerReadRepo: GamePlayerReadRepository;
      friendRequestReadRepo: FriendRequestReadRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: GetProfileInput): Promise<GetProfileOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const user = await this.ctx.userReadRepo.getBySlug(input.slug);
    if (!user) throw new AppError('Player not found');

    const areFriends =
      user._id !== session.userId &&
      (await this.ctx.friendRequestReadRepo.areFriends(session.userId, user._id));

    const finishedGames = await this.ctx.gamePlayerReadRepo.finishedByUserId(user._id);

    return {
      id: user._id,
      username: user.username,
      slug: user.slug,
      mmr: user.mmr,
      stats: computeProfileStats(
        finishedGames.map(gamePlayer => ({
          // finished games always have a result
          result: gamePlayer.result!,
          factionId: gamePlayer.factionId ?? null
        }))
      ),
      canSeeMatchHistory: canSeeMatchHistory({
        viewerId: session.userId,
        ownerId: user._id,
        areFriends
      })
    };
  }
}
