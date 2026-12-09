import { GAME_STATUS, GAME_TYPES, type GameStatus, type GameType } from '../game/game.constants';
import type { UserId } from '../users/entities/user.entity';
import { CURRENCY_REWARDS, GAME_REWARDS_LIMITS } from './currency.constants';

export type GameRewardsInput = {
  type: GameType | undefined;
  status: GameStatus;
  winnerId: UserId | null | undefined;
  elapsedTurns: number | undefined;
  players: ReadonlyArray<{ userId: UserId; rewardedGamesToday: number }>;
};

// the gold a player got from a game, as shown to them once it ends
export type PlayerGameRewards = {
  userId: UserId;
  victoryGold: number;
  participationGold: number;
  dailyCapReached: boolean;
};

// one entry per player, or none when the game isn't rewarded
export const computeGameRewards = (input: GameRewardsInput): PlayerGameRewards[] => {
  // lobby and friendly games are not rewarded, so two accounts can't farm gold together
  if (input.type !== GAME_TYPES.MATCHMAKING) return [];
  if (input.status !== GAME_STATUS.FINISHED) return [];
  if ((input.elapsedTurns ?? 0) < GAME_REWARDS_LIMITS.MIN_ELAPSED_TURNS) return [];

  return input.players.map(player => {
    if (player.rewardedGamesToday >= GAME_REWARDS_LIMITS.DAILY_GAMES_CAP) {
      return {
        userId: player.userId,
        victoryGold: 0,
        participationGold: 0,
        dailyCapReached: true
      };
    }

    return {
      userId: player.userId,
      victoryGold:
        player.userId === input.winnerId ? CURRENCY_REWARDS.GAME_VICTORY_BASE : 0,
      participationGold: CURRENCY_REWARDS.GAME_PARTICIPATION,
      dailyCapReached: false
    };
  });
};
