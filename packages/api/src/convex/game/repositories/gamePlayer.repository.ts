import type { PaginationOptions } from 'convex/server';
import type { Id } from '../../_generated/dataModel';
import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import { type DeckId } from '../../deck/entities/deck.entity';
import type { DeckFactionId } from '@game/engine/src/card/factions/factions';
import { DomainError } from '../../utils/error';
import { GamePlayer, type GamePlayerDoc } from '../entities/gamePlayer.entity';
import { type GameId } from '../entities/game.entity';
import { type UserId } from '../../users/entities/user.entity';
import type { UserRepository } from '../../users/repositories/user.repository';
import type { GamePlayerMapper } from '../mappers/gamePlayer.mapper';

export class GamePlayerReadRepository {
  static INJECTION_KEY = 'gamePlayerReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}
  async getById(gamePlayerId: Id<'gamePlayers'>) {
    return this.ctx.db.get(gamePlayerId);
  }

  async byUserId(userId: Id<'users'>) {
    return this.ctx.db
      .query('gamePlayers')
      .withIndex('by_user_id', q => q.eq('userId', userId))
      .order('desc')
      .first();
  }

  async byGameId(gameId: Id<'games'>) {
    return this.ctx.db
      .query('gamePlayers')
      .withIndex('by_game_id', q => q.eq('gameId', gameId))
      .collect();
  }

  // the user's finished games, most recently finished first
  private finishedByUserIdQuery(userId: Id<'users'>) {
    return this.ctx.db
      .query('gamePlayers')
      .withIndex('by_user_id_finished_at', q =>
        q.eq('userId', userId).gte('finishedAt', 0)
      )
      .order('desc');
  }

  async finishedByUserId(userId: Id<'users'>) {
    return this.finishedByUserIdQuery(userId).collect();
  }

  async paginateFinishedByUserId(
    userId: Id<'users'>,
    paginationOpts: PaginationOptions
  ) {
    return this.finishedByUserIdQuery(userId).paginate(paginationOpts);
  }
}

export class GamePlayerRepository {
  static INJECTION_KEY = 'gamePlayerRepo' as const;

  constructor(
    private ctx: {
      db: DatabaseWriter;
      userRepo: UserRepository;
      gamePlayerMapper: GamePlayerMapper;
    }
  ) {}

  private async buildEntity(doc: GamePlayerDoc) {
    const userDoc = await this.ctx.userRepo.getById(doc.userId);

    if (!userDoc) throw new DomainError('User not found');

    return new GamePlayer(doc._id, { ...doc, username: userDoc.username.value });
  }

  async getById(gamePlayerId: Id<'gamePlayers'>) {
    const doc = await this.ctx.db.get(gamePlayerId);

    if (!doc) return null;

    return this.buildEntity(doc);
  }

  async byUserId(userId: Id<'users'>) {
    const doc = await this.ctx.db
      .query('gamePlayers')
      .withIndex('by_user_id', q => q.eq('userId', userId))
      .order('desc')
      .first();
    if (!doc) return null;

    return this.buildEntity(doc);
  }

  async byGameId(gameId: Id<'games'>) {
    const docs = await this.ctx.db
      .query('gamePlayers')
      .withIndex('by_game_id', q => q.eq('gameId', gameId))
      .collect();

    return Promise.all(docs.map(doc => this.buildEntity(doc)));
  }

  async create(data: {
    deckId: DeckId;
    factionId: DeckFactionId | undefined;
    userId: UserId;
    gameId: GameId;
  }) {
    const gameId = await this.ctx.db.insert('gamePlayers', data);

    return gameId;
  }

  async save(gamePlayer: GamePlayer) {
    await this.ctx.db.replace(
      gamePlayer.id,
      this.ctx.gamePlayerMapper.toPersistence(gamePlayer)
    );
  }
}
