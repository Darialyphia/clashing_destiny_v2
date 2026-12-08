import { GAME_STATUS, GAME_TYPES, type GameStatus, type GameType } from '../game/game.constants';
import type { UserId } from '../users/entities/user.entity';
import {
  CURRENCY_REWARDS,
  CURRENCY_SOURCES,
  GAME_REWARDS_LIMITS,
  type CurrencySource
} from './currency.constants';

export type GameRewardsInput = {
  type: GameType | undefined;
  status: GameStatus;
  winnerId: UserId | null | undefined;
  elapsedTurns: number | undefined;
  players: ReadonlyArray<{ userId: UserId; rewardedGamesToday: number }>;
};

export type GameReward = {
  userId: UserId;
  source: CurrencySource;
  amount: number;
};

export const computeGameRewards = (input: GameRewardsInput): GameReward[] => {
  // lobby and friendly games are not rewarded, so two accounts can't farm gold together
  if (input.type !== GAME_TYPES.MATCHMAKING) return [];
  if (input.status !== GAME_STATUS.FINISHED) return [];
  if ((input.elapsedTurns ?? 0) < GAME_REWARDS_LIMITS.MIN_ELAPSED_TURNS) return [];

  return input.players.flatMap(player => {
    if (player.rewardedGamesToday >= GAME_REWARDS_LIMITS.DAILY_GAMES_CAP) return [];

    const rewards: GameReward[] = [];
    if (player.userId === input.winnerId) {
      rewards.push({
        userId: player.userId,
        source: CURRENCY_SOURCES.GAME_VICTORY,
        amount: CURRENCY_REWARDS.GAME_VICTORY_BASE
      });
    }
    rewards.push({
      userId: player.userId,
      source: CURRENCY_SOURCES.GAME_PARTICIPATION,
      amount: CURRENCY_REWARDS.GAME_PARTICIPATION
    });
    return rewards;
  });
};
