import type { FriendRequestReadRepository } from '../friend/repositories/friendRequest.repository';
import type { UserId } from '../users/entities/user.entity';
import { AppError } from '../utils/error';

// a player's Profile is visible to every player, their Match History only to them and their Friends
export const canSeeMatchHistory = (input: {
  viewerId: UserId;
  ownerId: UserId;
  areFriends: boolean;
}) => input.viewerId === input.ownerId || input.areFriends;

export const ensureCanSeeMatchHistory = async (
  friendRequestReadRepo: FriendRequestReadRepository,
  viewerId: UserId,
  ownerId: UserId
) => {
  const areFriends =
    viewerId !== ownerId && (await friendRequestReadRepo.areFriends(viewerId, ownerId));

  if (!canSeeMatchHistory({ viewerId, ownerId, areFriends })) {
    throw new AppError('This match history is private');
  }
};
