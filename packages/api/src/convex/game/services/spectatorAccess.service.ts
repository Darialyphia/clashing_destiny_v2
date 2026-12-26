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

// a spectator watches from a player's side, and is shown either everything or only what that player sees
export type SpectatorPerspective = {
  kind: 'omniscient' | 'player';
  playerId: UserId;
};

export type SpectatorAccess =
  | { canSpectate: true; perspective: SpectatorPerspective }
  | { canSpectate: false; reason: string };

/**
 * - a lobby's spectators can watch its game, from the first player's side unless they picked one
 * - otherwise, a player's friends can watch the game from that player's side.
 *   Every player who is the viewer's friend must let friends spectate their games.
 * - no one else can spectate
 *
 * Spectators only see what the player they watch sees, so they can't tell them what the opponent holds,
 * unless the game's options reveal every card to them.
 */
export const decideSpectatorAccess = (input: {
  viewerId: UserId;
  isLobbySpectator: boolean;
  revealsEveryCard: boolean;
  players: Array<{
    userId: UserId;
    username: string;
    isFriend: boolean;
    allowsFriendsToSpectate: boolean;
  }>;
  // the player whose side the viewer wants to watch, when they can watch several
  preferredPlayerId?: UserId;
}): SpectatorAccess => {
  if (input.players.some(player => player.userId === input.viewerId)) {
    return { canSpectate: false, reason: 'You are playing this game' };
  }

  const watchOneOf = (players: typeof input.players): SpectatorAccess => {
    const watched =
      players.find(player => player.userId === input.preferredPlayerId) ?? players[0];
    return {
      canSpectate: true,
      perspective: {
        kind: input.revealsEveryCard ? 'omniscient' : 'player',
        playerId: watched.userId
      }
    };
  };

  if (input.isLobbySpectator) return watchOneOf(input.players);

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

  return watchOneOf(friends);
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
      // in teaching mode the players already see each other's hand
      revealsEveryCard:
        game.options.teachingMode || (game.options.omniscientSpectators ?? false),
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
