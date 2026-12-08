import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { Id } from '../../_generated/dataModel';
import type { UserReadRepository } from '../../users/repositories/user.repository';
import type { FriendlyChallengeReadRepository } from '../repositories/friendlyChallenge.repository';
import type { LobbyReadRepository } from '../../lobby/repositories/lobby.repository';
import { FRIENDLY_CHALLENGE_STATUS } from '../friend.constants';
import { LOBBY_STATUS } from '../../lobby/lobby.constants';

type ChallengeOpponent = { id: Id<'users'>; username: string };

export type GetFriendlyChallengesOutput = {
  incoming: Array<{ id: Id<'friendlyChallenges'>; challenger: ChallengeOpponent }>;
  outgoing: Array<{ id: Id<'friendlyChallenges'>; challenged: ChallengeOpponent }>;
  // outgoing challenges accepted by the challenged player, whose lobby is still waiting
  accepted: Array<{
    id: Id<'friendlyChallenges'>;
    challenged: ChallengeOpponent;
    lobbyId: Id<'lobbies'>;
  }>;
  // outgoing challenges declined by the challenged player, not yet acknowledged
  declined: Array<{ id: Id<'friendlyChallenges'>; challenged: ChallengeOpponent }>;
};

export class GetFriendlyChallengesUseCase
  implements UseCase<never, GetFriendlyChallengesOutput>
{
  static INJECTION_KEY = 'getFriendlyChallengesUseCase' as const;

  constructor(
    private ctx: {
      friendlyChallengeReadRepo: FriendlyChallengeReadRepository;
      userReadRepo: UserReadRepository;
      lobbyReadRepo: LobbyReadRepository;
      session: AuthSession | null;
    }
  ) {}

  private async getOpponent(userId: Id<'users'>): Promise<ChallengeOpponent> {
    const user = await this.ctx.userReadRepo.getById(userId);
    return { id: userId, username: user?.username ?? 'Unknown User' };
  }

  async execute(): Promise<GetFriendlyChallengesOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const [asChallenged, asChallenger] = await Promise.all([
      this.ctx.friendlyChallengeReadRepo.getPendingByChallengedId(session.userId),
      this.ctx.friendlyChallengeReadRepo.getByChallengerId(session.userId)
    ]);

    const incoming = await Promise.all(
      asChallenged.map(async challenge => ({
        id: challenge._id,
        challenger: await this.getOpponent(challenge.challengerId)
      }))
    );

    const outgoing = await Promise.all(
      asChallenger
        .filter(challenge => challenge.status === FRIENDLY_CHALLENGE_STATUS.PENDING)
        .map(async challenge => ({
          id: challenge._id,
          challenged: await this.getOpponent(challenge.challengedId)
        }))
    );

    const declined = await Promise.all(
      asChallenger
        .filter(challenge => challenge.status === FRIENDLY_CHALLENGE_STATUS.DECLINED)
        .map(async challenge => ({
          id: challenge._id,
          challenged: await this.getOpponent(challenge.challengedId)
        }))
    );

    const accepted: GetFriendlyChallengesOutput['accepted'] = [];
    for (const challenge of asChallenger) {
      if (challenge.status !== FRIENDLY_CHALLENGE_STATUS.ACCEPTED) continue;
      if (!challenge.lobbyId) continue;
      const lobby = await this.ctx.lobbyReadRepo.getById(challenge.lobbyId);
      if (!lobby || lobby.status !== LOBBY_STATUS.WAITING_FOR_PLAYERS) continue;

      accepted.push({
        id: challenge._id,
        lobbyId: challenge.lobbyId,
        challenged: await this.getOpponent(challenge.challengedId)
      });
    }

    return { incoming, outgoing, accepted, declined };
  }
}
