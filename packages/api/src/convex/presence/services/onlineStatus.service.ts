import type { QueryCtx } from '../../_generated/server';
import type { UserId } from '../../users/entities/user.entity';
import { ONLINE_ROOM_ID } from '../presence.constants';
import { presence } from '../presenceComponent';

export class OnlineStatusService {
  static INJECTION_KEY = 'onlineStatusService' as const;

  constructor(private ctx: { presenceCtx: Pick<QueryCtx, 'runQuery'> }) {}

  // reads only the user's online presence rows: a subscribed query re-runs when they join or leave, not on heartbeats
  async isOnline(userId: UserId) {
    const rooms = await presence.listUser(this.ctx.presenceCtx, userId, true);
    return rooms.some(room => room.roomId === ONLINE_ROOM_ID);
  }
}
