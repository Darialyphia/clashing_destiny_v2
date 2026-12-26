import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { EventEmitter } from '../../shared/eventEmitter';
import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { FriendlyChallengeId } from '../entities/friendlyChallenge.entity';
import { FriendlyChallengeAcceptedEvent } from '../events/friendlyChallengeAccepted.event';
import type { FriendlyChallengeRepository } from '../repositories/friendlyChallenge.repository';
import type { PlayerAvailabilityService } from '../services/playerAvailability.service';
import type { UserRepository } from '../../users/repositories/user.repository';
import type { LobbyRepository } from '../../lobby/repositories/lobby.repository';
import type { LobbyUserRepository } from '../../lobby/repositories/lobbyUser.repository';
import type { LobbyId } from '../../lobby/entities/lobby.entity';
import { LOBBY_USER_ROLES, LOBBY_VISIBILITY } from '../../lobby/lobby.constants';

export type AcceptFriendlyChallengeInput = {
  challengeId: FriendlyChallengeId;
};

export type AcceptFriendlyChallengeOutput = {
  success: boolean;
  lobbyId: LobbyId;
};

export class AcceptFriendlyChallengeUseCase
  implements UseCase<AcceptFriendlyChallengeInput, AcceptFriendlyChallengeOutput>
{
  static INJECTION_KEY = 'acceptFriendlyChallengeUseCase' as const;

  constructor(
    private ctx: {
      friendlyChallengeRepo: FriendlyChallengeRepository;
      playerAvailabilityService: PlayerAvailabilityService;
      userRepo: UserRepository;
      lobbyRepo: LobbyRepository;
      lobbyUserRepo: LobbyUserRepository;
      session: AuthSession | null;
      eventEmitter: EventEmitter;
    }
  ) {}

  async execute(
    input: AcceptFriendlyChallengeInput
  ): Promise<AcceptFriendlyChallengeOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const friendlyChallenge = await this.ctx.friendlyChallengeRepo.getById(
      input.challengeId
    );
    if (!friendlyChallenge) {
      throw new AppError('Friendly challenge not found');
    }

    if (!friendlyChallenge.canAccept(session.userId)) {
      throw new AppError('You are not authorized to accept this friendly challenge');
    }

    const [challenger, challenged] = await Promise.all([
      this.ctx.userRepo.getById(friendlyChallenge.challengerId),
      this.ctx.userRepo.getById(friendlyChallenge.challengedId)
    ]);
    if (!challenger || !challenged) {
      throw new AppError('User not found');
    }

    if (await this.ctx.playerAvailabilityService.isBusy(challenged.id)) {
      throw new AppError(
        'You cannot accept a challenge while in a lobby, in matchmaking or in a game'
      );
    }
    if (await this.ctx.playerAvailabilityService.isBusy(challenger.id)) {
      throw new AppError(`${challenger.username.value} is busy`);
    }

    const lobby = await this.ctx.lobbyRepo.create({
      name: `${challenger.username.value} vs ${challenged.username.value}`,
      ownerId: challenger.id,
      visibility: LOBBY_VISIBILITY.PRIVATE,
      options: {
        disableTurnTimers: false,
        teachingMode: false,
        omniscientSpectators: false
      }
    });
    await this.ctx.lobbyUserRepo.create({
      lobbyId: lobby.id,
      userId: challenged.id,
      role: LOBBY_USER_ROLES.PLAYER
    });

    friendlyChallenge.accept(lobby.id);
    await this.ctx.friendlyChallengeRepo.save(friendlyChallenge);

    await this.ctx.eventEmitter.emit(
      FriendlyChallengeAcceptedEvent.EVENT_NAME,
      new FriendlyChallengeAcceptedEvent(friendlyChallenge)
    );

    return { success: true, lobbyId: lobby.id };
  }
}
