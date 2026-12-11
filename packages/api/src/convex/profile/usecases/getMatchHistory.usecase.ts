import type { PaginationOptions, PaginationResult } from 'convex/server';
import type { DeckFactionId } from '@game/engine/src/card/factions/factions';
import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { FriendRequestReadRepository } from '../../friend/repositories/friendRequest.repository';
import type { GameId } from '../../game/entities/game.entity';
import type { GamePlayerDoc } from '../../game/entities/gamePlayer.entity';
import type { GameResult, GameType } from '../../game/game.constants';
import type { GameReadRepository } from '../../game/repositories/game.repository';
import type { GamePlayerReadRepository } from '../../game/repositories/gamePlayer.repository';
import type { GameReplayReadRepository } from '../../game/repositories/gameReplay.repository';
import type { Id } from '../../_generated/dataModel';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import type { UserReadRepository } from '../../users/repositories/user.repository';
import { AppError } from '../../utils/error';
import { ensureCanSeeMatchHistory } from '../profile.guards';

export type GetMatchHistoryInput = {
  slug: string;
  paginationOpts: PaginationOptions;
};

export type MatchHistoryEntry = {
  gameId: GameId;
  finishedAt: number;
  // undefined for games created before it was recorded
  type: GameType | undefined;
  result: GameResult;
  // null for games played before it was recorded, and for legacy decks without one
  factionId: DeckFactionId | null;
  opponent: {
    id: UserId;
    username: string;
    // null for a deleted account, which has no profile
    slug: string | null;
    factionId: DeckFactionId | null;
  } | null;
  // null for games that aren't rated: Lobby games, Friendly Challenges, draws...
  mmr: { before: number; after: number } | null;
  // null when the game has no Replay: Friendly Challenges, games played before replays existed...
  replayId: Id<'gameReplays'> | null;
};

// most recently finished games first
export type GetMatchHistoryOutput = PaginationResult<MatchHistoryEntry>;

export class GetMatchHistoryUseCase
  implements UseCase<GetMatchHistoryInput, GetMatchHistoryOutput>
{
  static INJECTION_KEY = 'getMatchHistoryUseCase' as const;

  constructor(
    private ctx: {
      userReadRepo: UserReadRepository;
      gameReadRepo: GameReadRepository;
      gamePlayerReadRepo: GamePlayerReadRepository;
      gameReplayReadRepo: GameReplayReadRepository;
      friendRequestReadRepo: FriendRequestReadRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(input: GetMatchHistoryInput): Promise<GetMatchHistoryOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const user = await this.ctx.userReadRepo.getBySlug(input.slug);
    if (!user) throw new AppError('Player not found');

    await ensureCanSeeMatchHistory(
      this.ctx.friendRequestReadRepo,
      session.userId,
      user._id
    );

    const result = await this.ctx.gamePlayerReadRepo.paginateFinishedByUserId(
      user._id,
      input.paginationOpts
    );

    return {
      ...result,
      page: await Promise.all(result.page.map(gamePlayer => this.toEntry(gamePlayer)))
    };
  }

  private async toEntry(gamePlayer: GamePlayerDoc): Promise<MatchHistoryEntry> {
    const game = await this.ctx.gameReadRepo.getById(gamePlayer.gameId);
    if (!game) throw new AppError('Game not found');

    const players = await this.ctx.gamePlayerReadRepo.byGameId(game._id);
    const opponentPlayer = players.find(player => player.userId !== gamePlayer.userId);
    const opponentUser = opponentPlayer
      ? await this.ctx.userReadRepo.getById(opponentPlayer.userId)
      : null;
    const replay = await this.ctx.gameReplayReadRepo.getByGameId(game._id);

    return {
      gameId: game._id,
      // finished games always have these
      finishedAt: gamePlayer.finishedAt!,
      result: gamePlayer.result!,
      type: game.type,
      factionId: gamePlayer.factionId ?? null,
      opponent:
        opponentPlayer && opponentUser
          ? {
              id: opponentUser._id,
              username: opponentUser.username,
              slug: opponentUser.deletedAt === undefined ? opponentUser.slug : null,
              factionId: opponentPlayer.factionId ?? null
            }
          : null,
      mmr:
        gamePlayer.mmrBefore !== undefined && gamePlayer.mmrAfter !== undefined
          ? { before: gamePlayer.mmrBefore, after: gamePlayer.mmrAfter }
          : null,
      replayId: replay?._id ?? null
    };
  }
}
