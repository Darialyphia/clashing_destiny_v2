import type { UserId } from '../users/entities/user.entity';
import { GAME_RESULTS, type GameResult } from './game.constants';

// the Game Result of a finished game for one of its players; a game without a winner is a draw
export const gameResultFor = (
  winnerId: UserId | null | undefined,
  userId: UserId
): GameResult => {
  if (!winnerId) return GAME_RESULTS.DRAW;
  return winnerId === userId ? GAME_RESULTS.VICTORY : GAME_RESULTS.DEFEAT;
};
