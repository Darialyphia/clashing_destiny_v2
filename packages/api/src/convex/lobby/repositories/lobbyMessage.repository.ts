import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import type { Id } from '../../_generated/dataModel';
import type { UserId } from '../../users/entities/user.entity';
import { MAX_MESSAGES_PER_LOBBY } from '../lobbyChat';

export class LobbyMessageReadRepository {
  static INJECTION_KEY = 'lobbyMessageReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  // oldest first
  async getByLobbyId(lobbyId: Id<'lobbies'>) {
    return this.ctx.db
      .query('lobbyMessages')
      .withIndex('by_lobby_id', q => q.eq('lobbyId', lobbyId))
      .collect();
  }
}

export class LobbyMessageRepository {
  static INJECTION_KEY = 'lobbyMessageRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  // oldest first
  async getByLobbyId(lobbyId: Id<'lobbies'>) {
    return this.ctx.db
      .query('lobbyMessages')
      .withIndex('by_lobby_id', q => q.eq('lobbyId', lobbyId))
      .collect();
  }

  // only the most recent messages of a lobby are kept
  async create(data: { lobbyId: Id<'lobbies'>; authorId: UserId; text: string }) {
    await this.ctx.db.insert('lobbyMessages', data);

    const messages = await this.getByLobbyId(data.lobbyId);
    for (const message of messages.slice(0, -MAX_MESSAGES_PER_LOBBY)) {
      await this.ctx.db.delete(message._id);
    }
  }

  async deleteByLobbyId(lobbyId: Id<'lobbies'>) {
    for (const message of await this.getByLobbyId(lobbyId)) {
      await this.ctx.db.delete(message._id);
    }
  }
}
