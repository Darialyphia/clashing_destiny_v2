import { Glicko2 } from 'glicko2';
import type { UserId } from '../users/entities/user.entity';
import {
  GAME_STATUS,
  GAME_TYPES,
  MMR_SETTINGS,
  type GameStatus,
  type GameType
} from './game.constants';

export type Rating = {
  mmr: number;
  deviation: number;
  volatility: number;
};

export type GameRatingsInput = {
  type: GameType | undefined;
  status: GameStatus;
  winnerId: UserId | null | undefined;
  players: ReadonlyArray<{ userId: UserId; rating: Rating }>;
};

export type RatingChange = {
  userId: UserId;
  before: Rating;
  after: Rating;
};

export const computeGameRatings = (input: GameRatingsInput): RatingChange[] => {
  // lobby and friendly games are not rated, so two accounts can't farm MMR together
  if (input.type !== GAME_TYPES.MATCHMAKING) return [];
  if (input.status !== GAME_STATUS.FINISHED) return [];
  if (!input.winnerId) return [];

  const glicko = new Glicko2({ tau: MMR_SETTINGS.TAU });
  const [first, second] = input.players.map(player => ({
    player,
    glickoPlayer: glicko.makePlayer(
      player.rating.mmr,
      player.rating.deviation,
      player.rating.volatility
    )
  }));

  // each game is its own rating period
  glicko.updateRatings([
    [first.glickoPlayer, second.glickoPlayer, first.player.userId === input.winnerId ? 1 : 0]
  ]);

  return [first, second].map(({ player, glickoPlayer }) => ({
    userId: player.userId,
    before: player.rating,
    after: {
      mmr: glickoPlayer.getRating(),
      deviation: glickoPlayer.getRd(),
      volatility: glickoPlayer.getVol()
    }
  }));
};
