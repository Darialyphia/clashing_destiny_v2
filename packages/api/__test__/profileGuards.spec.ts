import { describe, expect, it } from 'vitest';
import { canSeeMatchHistory } from '../src/convex/profile/profile.guards';
import type { UserId } from '../src/convex/users/entities/user.entity';

const alice = 'alice' as UserId;
const bob = 'bob' as UserId;

describe('canSeeMatchHistory', () => {
  it('lets players see their own match history', () => {
    expect(canSeeMatchHistory({ viewerId: alice, ownerId: alice, areFriends: false })).toBe(
      true
    );
  });

  it("lets players see their friends' match history", () => {
    expect(canSeeMatchHistory({ viewerId: alice, ownerId: bob, areFriends: true })).toBe(
      true
    );
  });

  it('hides the match history of players who are not friends', () => {
    expect(canSeeMatchHistory({ viewerId: alice, ownerId: bob, areFriends: false })).toBe(
      false
    );
  });
});
