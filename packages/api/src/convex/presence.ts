import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { ensureAuthenticated, mutationWithSession } from './auth/auth.utils';
import { presence } from './presence/presenceComponent';
import { ONLINE_ROOM_ID } from './presence/presence.constants';

export const heartbeat = mutationWithSession({
  args: {
    roomId: v.string(),
    presenceSessionId: v.string(),
    interval: v.number()
  },
  handler: async (ctx, args) => {
    const session = ensureAuthenticated(ctx.session);

    const { roomToken, sessionToken } = await presence.heartbeat(
      ctx,
      args.roomId,
      session.userId,
      args.presenceSessionId,
      args.interval
    );

    // without the room token nobody can list everyone who is online
    return {
      roomToken: args.roomId === ONLINE_ROOM_ID ? null : roomToken,
      sessionToken
    };
  }
});

export const list = query({
  args: { roomToken: v.string() },
  handler: async (ctx, args) => {
    return presence.list(ctx, args.roomToken);
  }
});

export const disconnect = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    return presence.disconnect(ctx, args.sessionToken);
  }
});
