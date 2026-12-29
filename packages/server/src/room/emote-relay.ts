import {
  canUseEmote,
  GAME_EMOTE_RATE_LIMIT,
  isOverRateLimit,
  type EmoteId
} from '@game/api';
import type { IoSocket } from '../io';

/** Passes on the emotes of the players, except those they don't have or send too fast. */
export class EmoteRelay {
  // by player, as they can come back with another socket
  private sentAt = new Map<string, number[]>();

  constructor(private relay: (emote: { playerId: string; emoteId: EmoteId }) => void) {}

  /**
   * Listens to the emotes of a player.
   * Returns a function that stops listening.
   */
  attach(socket: IoSocket) {
    const playerId = socket.data.user.id;
    const onEmote = (emoteId: unknown) => {
      if (!canUseEmote(emoteId, socket.data.cosmetics)) return;

      const now = Date.now();
      const sentAt = this.sentAt.get(playerId) ?? [];
      if (isOverRateLimit(sentAt, now, GAME_EMOTE_RATE_LIMIT)) return;
      this.sentAt.set(playerId, [...sentAt, now].slice(-GAME_EMOTE_RATE_LIMIT.count));

      this.relay({ playerId, emoteId });
    };

    socket.on('emote', onEmote);
    return () => {
      socket.off('emote', onEmote);
    };
  }
}
