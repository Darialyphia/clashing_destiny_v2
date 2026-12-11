import type { StorageWriter } from 'convex/server';
import type { Id } from '../../_generated/dataModel';
import type { DatabaseWriter } from '../../_generated/server';
import type { GameId } from '../entities/game.entity';

export type ReplayStorageId = Id<'_storage'>;

export class GameReplayRepository {
  static INJECTION_KEY = 'gameReplayRepo' as const;

  constructor(private ctx: { db: DatabaseWriter; storage: StorageWriter }) {}

  getByGameId(gameId: GameId) {
    return this.ctx.db
      .query('gameReplays')
      .withIndex('by_game_id', q => q.eq('gameId', gameId))
      .unique();
  }

  generateUploadUrl() {
    return this.ctx.storage.generateUploadUrl();
  }

  deleteFile(storageId: ReplayStorageId) {
    return this.ctx.storage.delete(storageId);
  }

  async create(input: {
    gameId: GameId;
    storageId: ReplayStorageId;
    engineVersion: string;
  }) {
    return this.ctx.db.insert('gameReplays', input);
  }
}
