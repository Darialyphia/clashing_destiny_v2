import { internal } from '../../_generated/api';
import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import type { Scheduler } from 'convex/server';
import type { DeckId } from '../../deck/entities/deck.entity';
import type { MatchmakingId } from '../../matchmaking/entities/matchmaking.entity';
import type { UserId } from '../../users/entities/user.entity';
import { Game, type GameDoc, type GameId } from '../entities/game.entity';
import {
  GAME_STATUS,
  INITIALIZING_GAME_TIMEOUT_MS,
  LIVE_GAME_STATUSES,
  type GameStatus,
  type GameType
} from '../game.constants';
import type { GameMapper } from '../mappers/game.mapper';
import type {
  GamePlayerReadRepository,
  GamePlayerRepository
} from './gamePlayer.repository';

export class GameReadRepository {
  static INJECTION_KEY = 'gameReadRepo' as const;

  constructor(
    private ctx: { db: DatabaseReader; gamePlayerReadRepo: GamePlayerReadRepository }
  ) {}

  async getById(gameId: GameId) {
    return this.ctx.db.get(gameId);
  }

  async getByUserId(userId: UserId) {
    const gamePlayer = await this.ctx.db
      .query('gamePlayers')
      .withIndex('by_user_id', q => q.eq('userId', userId))
      .order('desc')
      .first();

    if (!gamePlayer) return null;

    return this.ctx.db.get(gamePlayer.gameId);
  }

  // initializing, waiting for players or ongoing
  async isInLiveGame(userId: UserId) {
    const game = await this.getByUserId(userId);
    return !!game && LIVE_GAME_STATUSES.includes(game.status);
  }

  async getByUserIdAndStatus(userId: UserId, status: GameStatus) {
    const gamePlayer = await this.ctx.gamePlayerReadRepo.byUserId(userId);

    if (!gamePlayer) return null;

    const game = await this.ctx.db.get(gamePlayer.gameId);

    if (!game || game.status !== status) return null;

    return game;
  }

  // not truncated on purpose: the game server destroys the room of any game missing from this list
  async getLive() {
    const games = await Promise.all(
      LIVE_GAME_STATUSES.map(status =>
        this.ctx.db
          .query('games')
          .withIndex('by_status', q => q.eq('status', status))
          .collect()
      )
    );

    return games.flat();
  }
}

export class GameRepository {
  static INJECTION_KEY = 'gameRepo' as const;

  constructor(
    private ctx: {
      db: DatabaseWriter;
      gamePlayerRepo: GamePlayerRepository;
      gameMapper: GameMapper;
      scheduler: Scheduler;
    }
  ) {}

  private async buildEntity(doc: GameDoc) {
    const players = await this.ctx.gamePlayerRepo.byGameId(doc._id);

    return new Game(doc._id, { game: doc, players });
  }

  async getById(gameId: GameId) {
    const doc = await this.ctx.db.get(gameId);

    if (!doc) return null;

    return this.buildEntity(doc);
  }

  async byUserId(userId: UserId) {
    const gamePlayer = await this.ctx.gamePlayerRepo.byUserId(userId);

    if (!gamePlayer) return null;

    const gameDoc = await this.ctx.db.get(gamePlayer.gameId);
    if (!gameDoc) return null;

    return this.buildEntity(gameDoc);
  }

  async byUserIdAndStatus(userId: UserId, status: GameStatus) {
    const gamePlayer = await this.ctx.gamePlayerRepo.byUserId(userId);

    if (!gamePlayer) return null;

    const gameDoc = await this.ctx.db.get(gamePlayer.gameId);
    if (!gameDoc || gameDoc.status !== status) return null;

    return this.buildEntity(gameDoc);
  }

  async create(
    players: Array<{ userId: UserId; deckId: DeckId }>,
    options: GameDoc['options'],
    type: GameType,
    matchmakingId?: MatchmakingId
  ) {
    const gameId = await this.ctx.db.insert('games', {
      seed: `${Date.now()}`,
      status: GAME_STATUS.INITIALIZING,
      type,
      matchmakingId,
      options
    });

    for (const player of players) {
      const deck = await this.ctx.db.get(player.deckId);
      await this.ctx.gamePlayerRepo.create({
        deckId: player.deckId,
        factionId: deck?.factionId,
        userId: player.userId,
        gameId: gameId
      });
    }

    const game = (await this.getById(gameId))!;
    await this.scheduleCancellation(game, INITIALIZING_GAME_TIMEOUT_MS);
    await this.save(game);

    return game;
  }

  async save(game: Game) {
    await this.ctx.db.patch(game.id, this.ctx.gameMapper.toPersistence(game));
  }

  async abortCancellation(game: Game) {
    if (!game.cancellationId) {
      throw new Error('No cancellation scheduled for this game');
    }
    await this.ctx.scheduler.cancel(game.cancellationId);
    game.abortCancellation();
  }

  async scheduleCancellation(game: Game, timeoutMs: number) {
    const cancellationId = await this.ctx.scheduler.runAfter(
      timeoutMs,
      internal.games.internalCancel,
      { gameId: game.id }
    );

    game.scheduleCancellation(cancellationId);
  }
}
