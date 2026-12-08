import { describe, expect, it } from 'vitest';
import { computeGameRatings } from '../src/convex/game/gameRatings';
import type { UserId } from '../src/convex/users/entities/user.entity';

const alice = 'alice' as UserId;
const bob = 'bob' as UserId;

const newPlayerRating = { mmr: 1200, deviation: 350, volatility: 0.06 };

const finishedMatchmakingGame = {
  type: 'matchmaking',
  status: 'FINISHED',
  winnerId: alice,
  players: [
    { userId: alice, rating: newPlayerRating },
    { userId: bob, rating: newPlayerRating }
  ]
} as const;

describe('computeGameRatings', () => {
  it("raises the winner's MMR and lowers the loser's", () => {
    const [aliceChange, bobChange] = computeGameRatings(finishedMatchmakingGame);

    expect(aliceChange.userId).toBe(alice);
    expect(aliceChange.before).toEqual(newPlayerRating);
    expect(aliceChange.after.mmr).toBeCloseTo(1362.31, 1);
    expect(aliceChange.after.deviation).toBeCloseTo(290.32, 1);

    expect(bobChange.userId).toBe(bob);
    expect(bobChange.before).toEqual(newPlayerRating);
    expect(bobChange.after.mmr).toBeCloseTo(1037.69, 1);
    expect(bobChange.after.deviation).toBeCloseTo(290.32, 1);
  });

  it('rates the game the same way whichever player is listed first', () => {
    const [aliceChange, bobChange] = computeGameRatings({
      ...finishedMatchmakingGame,
      winnerId: bob
    });

    expect(aliceChange.after.mmr).toBeCloseTo(1037.69, 1);
    expect(bobChange.after.mmr).toBeCloseTo(1362.31, 1);
  });

  it.each(['lobby', 'friendly_challenge', undefined] as const)(
    'leaves MMR unchanged after a %s game',
    type => {
      expect(computeGameRatings({ ...finishedMatchmakingGame, type })).toEqual([]);
    }
  );

  it('leaves MMR unchanged after a cancelled game', () => {
    expect(
      computeGameRatings({ ...finishedMatchmakingGame, status: 'CANCELLED', winnerId: null })
    ).toEqual([]);
  });

  it('leaves MMR unchanged after a game without a winner', () => {
    expect(computeGameRatings({ ...finishedMatchmakingGame, winnerId: null })).toEqual([]);
  });
});
