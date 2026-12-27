import { GAME_OVER_REASONS } from '@game/engine/src/game/game.enums';
import type { GameEnding } from '@/game/composables/useGameLifecycle';
import type { Fighters, Side } from './fighters';

export type Point = { side: Side; turn: number | null };
export type Result = {
  /** null for a draw */
  winner: Side | null;
  isSurrender: boolean;
  /** how the game went: null when it was already over when the player came back to it */
  score: { points: Point[]; turn: number } | null;
};
export type Outcome = 'victory' | 'defeat' | 'draw';
export type Verdict = {
  outcome: Outcome;
  title: string;
  /** who the screen ends on: the one who won, or the player whatever happened to them */
  hero: Side;
};

/** What a game gave to the player: nothing when it isn't rated or rewarded. */
export type RatingChange = { before: number; after: number };
export type GoldReward = {
  victory: number;
  participation: number;
  dailyCapReached: boolean;
};

export const toResult = (
  { winners, reason, points, turn }: GameEnding,
  leftPlayerId: string
): Result => {
  const sideOf = (playerId: string): Side =>
    playerId === leftPlayerId ? 0 : 1;
  return {
    winner: winners.length === 1 ? sideOf(winners[0]) : null,
    isSurrender: reason === GAME_OVER_REASONS.SURRENDER,
    score: {
      points: points.map(point => ({
        side: sideOf(point.playerId),
        turn: point.turn
      })),
      turn
    }
  };
};

/** When there is nobody to root for, as the player only watched or played both sides, the winner is the hero. */
export const judge = (
  { winner }: Result,
  fighters: Fighters,
  isNeutral: boolean
): Verdict => {
  if (winner === null) return { outcome: 'draw', title: 'Draw', hero: 0 };
  if (isNeutral) {
    return {
      outcome: 'victory',
      title: `${fighters[winner].name} wins`,
      hero: winner
    };
  }
  return winner === 0
    ? { outcome: 'victory', title: 'Victory', hero: 0 }
    : { outcome: 'defeat', title: 'Defeat', hero: 0 };
};
