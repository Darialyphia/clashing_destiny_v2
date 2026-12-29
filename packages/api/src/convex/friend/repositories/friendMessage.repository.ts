import type { PaginationOptions } from 'convex/server';
import type { Id } from '../../_generated/dataModel';
import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import { toConversationKey } from '../conversation';

export class FriendMessageReadRepository {
  static INJECTION_KEY = 'friendMessageReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  // newest first
  async paginateConversation(
    userId: Id<'users'>,
    otherUserId: Id<'users'>,
    paginationOpts: PaginationOptions
  ) {
    const key = toConversationKey(userId, otherUserId);

    return this.ctx.db
      .query('friendMessages')
      .withIndex('by_conversation', q =>
        q.eq('user1Id', key.user1Id).eq('user2Id', key.user2Id)
      )
      .order('desc')
      .paginate(paginationOpts);
  }

  // messages sent to userId by otherUserId that userId hasn't read yet
  async countUnread(userId: Id<'users'>, otherUserId: Id<'users'>) {
    const key = toConversationKey(userId, otherUserId);

    const unread = await this.ctx.db
      .query('friendMessages')
      .withIndex('by_conversation', q =>
        q.eq('user1Id', key.user1Id).eq('user2Id', key.user2Id)
      )
      .filter(q =>
        q.and(q.eq(q.field('authorId'), otherUserId), q.eq(q.field('readAt'), undefined))
      )
      .collect();

    return unread.length;
  }
}

export class FriendMessageRepository {
  static INJECTION_KEY = 'friendMessageRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  // what authorId sent to recipientId after the given time
  async getSentSince(authorId: Id<'users'>, recipientId: Id<'users'>, since: number) {
    const key = toConversationKey(authorId, recipientId);

    return this.ctx.db
      .query('friendMessages')
      .withIndex('by_conversation', q =>
        q.eq('user1Id', key.user1Id).eq('user2Id', key.user2Id).gt('_creationTime', since)
      )
      .filter(q => q.eq(q.field('authorId'), authorId))
      .collect();
  }

  async create(input: {
    authorId: Id<'users'>;
    recipientId: Id<'users'>;
    text: string;
    emoteId?: string;
  }) {
    return this.ctx.db.insert('friendMessages', {
      ...toConversationKey(input.authorId, input.recipientId),
      authorId: input.authorId,
      text: input.text,
      emoteId: input.emoteId
    });
  }

  async markAsRead(userId: Id<'users'>, otherUserId: Id<'users'>) {
    const key = toConversationKey(userId, otherUserId);

    const unread = await this.ctx.db
      .query('friendMessages')
      .withIndex('by_conversation', q =>
        q.eq('user1Id', key.user1Id).eq('user2Id', key.user2Id)
      )
      .filter(q =>
        q.and(q.eq(q.field('authorId'), otherUserId), q.eq(q.field('readAt'), undefined))
      )
      .collect();

    const now = Date.now();
    await Promise.all(
      unread.map(message => this.ctx.db.patch(message._id, { readAt: now }))
    );

    return unread.length;
  }
}
