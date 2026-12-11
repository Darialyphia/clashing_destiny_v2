import type { FriendRequestReadRepository } from '../../friend/repositories/friendRequest.repository';
import type { LobbyReadRepository } from '../../lobby/repositories/lobby.repository';
import type { LobbyUserReadRepository } from '../../lobby/repositories/lobbyUser.repository';
import { LOBBY_USER_ROLES } from '../../lobby/lobby.constants';
import type { UserId } from '../../users/entities/user.entity';
import type { UserReadRepository } from '../../users/repositories/user.repository';
import type { UserSettingsReadRepository } from '../../users/repositories/userSettings.repository';
import type { GameId } from '../entities/game.entity';
import type { GameReadRepository } from '../repositories/game.repository';
import type { GamePlayerReadRepository } from '../repositories/gamePlayer.repository';

// what a spectator is shown: everything, or what one of the players sees
export type SpectatorPerspective =
  | { kind: 'omniscient' }
  | { kind: 'player'; playerId: UserId };

export type SpectatorAccess =
  | { canSpectate: true; perspective: SpectatorPerspective }
  | { canSpectate: false; reason: string };

/**
 * - a lobby's spectators watch its game with every card revealed
 * - otherwise, a player's friends can watch the game from that player's side, so they can't tell them what the opponent holds.
 *   Every player who is the viewer's friend must let friends spectate their games.
 * - no one else can spectate
 */
export const decideSpectatorAccess = (input: {
  viewerId: UserId;
  isLobbySpectator: boolean;
  players: Array<{
    userId: UserId;
    username: string;
    isFriend: boolean;
    allowsFriendsToSpectate: boolean;
  }>;
  // the friend whose side the viewer wants to watch, when several players are their friends
  preferredPlayerId?: UserId;
}): SpectatorAccess => {
  if (input.players.some(player => player.userId === input.viewerId)) {
    return { canSpectate: false, reason: 'You are playing this game' };
  }

  if (input.isLobbySpectator) {
    return { canSpectate: true, perspective: { kind: 'omniscient' } };
  }

  const friends = input.players.filter(player => player.isFriend);
  if (friends.length === 0) {
    return { canSpectate: false, reason: "You can only spectate your friends' games" };
  }

  const refusingFriend = friends.find(friend => !friend.allowsFriendsToSpectate);
  if (refusingFriend) {
    return {
      canSpectate: false,
      reason: `${refusingFriend.username} doesn't let friends spectate their games`
    };
  }

  const watchedFriend =
    friends.find(friend => friend.userId === input.preferredPlayerId) ?? friends[0];

  return {
    canSpectate: true,
    perspective: { kind: 'player', playerId: watchedFriend.userId }
  };
};

export class SpectatorAccessService {
  static INJECTION_KEY = 'spectatorAccessService' as const;

  constructor(
    private ctx: {
      gameReadRepo: GameReadRepository;
      gamePlayerReadRepo: GamePlayerReadRepository;
      lobbyReadRepo: LobbyReadRepository;
      lobbyUserReadRepo: LobbyUserReadRepository;
      friendRequestReadRepo: FriendRequestReadRepository;
      userReadRepo: UserReadRepository;
      userSettingsReadRepo: UserSettingsReadRepository;
    }
  ) {}

  async check(
    viewerId: UserId,
    gameId: GameId,
    preferredPlayerId?: UserId
  ): Promise<SpectatorAccess> {
    const game = await this.ctx.gameReadRepo.getById(gameId);
    if (!game) return { canSpectate: false, reason: 'Game not found' };

    const gamePlayers = await this.ctx.gamePlayerReadRepo.byGameId(gameId);
    const players = await Promise.all(
      gamePlayers.map(async ({ userId }) => {
        const user = await this.ctx.userReadRepo.getById(userId);
        return {
          userId,
          username: user?.username ?? 'A player',
          isFriend:
            userId !== viewerId &&
            (await this.ctx.friendRequestReadRepo.areFriends(viewerId, userId)),
          allowsFriendsToSpectate:
            await this.ctx.userSettingsReadRepo.allowsFriendsToSpectate(userId)
        };
      })
    );

    return decideSpectatorAccess({
      viewerId,
      isLobbySpectator: await this.isLobbySpectator(viewerId, gameId),
      players,
      preferredPlayerId
    });
  }

  private async isLobbySpectator(viewerId: UserId, gameId: GameId) {
    const lobby = await this.ctx.lobbyReadRepo.getByGameId(gameId);
    if (!lobby) return false;

    const lobbyUser = await this.ctx.lobbyUserReadRepo.getByLobbyAndUser(
      lobby._id,
      viewerId
    );
    return lobbyUser?.role === LOBBY_USER_ROLES.SPECTATOR;
  }
}
