import { Presence } from '@convex-dev/presence';
import { components } from '../_generated/api';
import type { UserId } from '../users/entities/user.entity';

// A room is any string that identifies a shared space (a lobby, a game, a page...).
export const presence = new Presence<string, UserId>(components.presence);
