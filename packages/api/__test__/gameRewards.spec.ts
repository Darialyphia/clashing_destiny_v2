import { describe, expect, it } from 'vitest';
import { computeGameRewards } from '../src/convex/currency/gameRewards';
import type { UserId } from '../src/convex/users/entities/user.entity';
import {
  CURRENCY_REWARDS,
  GAME_REWARDS_LIMITS
} from '../src/convex/currency/currency.constants';

const alice = 'alice' as UserId;
const bob = 'bob' as UserId;

const finishedMatchmakingGame = {
  type: 'matchmaking',
  status: 'FINISHED',
  winnerId: alice,
  elapsedTurns: 5,
  players: [
    { userId: alice, rewardedGamesToday: 0 },
    { userId: bob, rewardedGamesToday: 0 }
  ]
} as const;

describe('computeGameRewards', () => {
  it('gives the winner victory and participation gold, and the loser participation gold', () => {
    expect(computeGameRewards(finishedMatchmakingGame)).toEqual([
      {
        userId: alice,
        source: 'game_victory',
        amount: CURRENCY_REWARDS.GAME_VICTORY_BASE
      },
      {
        userId: alice,
        source: 'game_participation',
        amount: CURRENCY_REWARDS.GAME_PARTICIPATION
      },
      {
        userId: bob,
        source: 'game_participation',
        amount: CURRENCY_REWARDS.GAME_PARTICIPATION
      }
    ]);
  });

  it.each(['lobby', 'friendly_challenge', undefined] as const)(
    'gives nothing for a %s game',
    type => {
      expect(computeGameRewards({ ...finishedMatchmakingGame, type })).toEqual([]);
    }
  );

  it('gives nothing for a cancelled game', () => {
    expect(
      computeGameRewards({
        ...finishedMatchmakingGame,
        status: 'CANCELLED',
        winnerId: null
      })
    ).toEqual([]);
  });

  it.each([0, 1, undefined])(
    'gives nothing when the game ended after %s turns',
    elapsedTurns => {
      expect(computeGameRewards({ ...finishedMatchmakingGame, elapsedTurns })).toEqual(
        []
      );
    }
  );

  it('rewards a game that lasted the minimum number of turns', () => {
    expect(
      computeGameRewards({ ...finishedMatchmakingGame, elapsedTurns: 2 })
    ).toHaveLength(3);
  });

  it('gives nothing to a player who reached the daily cap, without affecting the opponent', () => {
    expect(
      computeGameRewards({
        ...finishedMatchmakingGame,
        players: [
          { userId: alice, rewardedGamesToday: GAME_REWARDS_LIMITS.DAILY_GAMES_CAP },
          { userId: bob, rewardedGamesToday: GAME_REWARDS_LIMITS.DAILY_GAMES_CAP - 1 }
        ]
      })
    ).toEqual([
      {
        userId: bob,
        source: 'game_participation',
        amount: CURRENCY_REWARDS.GAME_PARTICIPATION
      }
    ]);
  });

  it('gives both players participation gold only on a draw', () => {
    expect(computeGameRewards({ ...finishedMatchmakingGame, winnerId: null })).toEqual([
      {
        userId: alice,
        source: 'game_participation',
        amount: CURRENCY_REWARDS.GAME_PARTICIPATION
      },
      {
        userId: bob,
        source: 'game_participation',
        amount: CURRENCY_REWARDS.GAME_PARTICIPATION
      }
    ]);
  });
});
