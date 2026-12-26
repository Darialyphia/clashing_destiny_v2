import {
  GAME_OVER_REASONS,
  type GameOverReason
} from '@game/engine/src/game/game.enums';
import type { FinishedGame, Matchup } from '../prototypeBattle';
import type { Side } from '../prototypeSetup';

export type Outcome = 'victory' | 'defeat' | 'draw';
export type Verdict = {
  outcome: Outcome;
  title: string;
  reason: string;
  /** who the screen ends on: the one who won, or the player whatever happened to them */
  hero: Side;
  /** nobody to root for: the player only watched, or played both sides */
  isNeutral: boolean;
};

type Texts = { victory: string; defeat: string; draw: string };
const REASONS: Record<GameOverReason, Texts> = {
  [GAME_OVER_REASONS.VICTORY_POINTS]: {
    victory: 'You reached the Victory Point goal.',
    defeat: 'Your opponent reached the Victory Point goal.',
    draw: 'Both players reached the Victory Point goal.'
  },
  [GAME_OVER_REASONS.TURN_LIMIT]: {
    victory: 'You had the most Victory Points after the last turn.',
    defeat: 'Your opponent had the most Victory Points after the last turn.',
    draw: 'Both players were tied on Victory Points after the last turn.'
  },
  [GAME_OVER_REASONS.SURRENDER]: {
    victory: 'Your opponent surrendered.',
    defeat: 'You surrendered.',
    draw: 'The game ended in a surrender.'
  }
};
const NEUTRAL_REASONS: Record<
  GameOverReason,
  (winner: string, loser: string) => string
> = {
  [GAME_OVER_REASONS.VICTORY_POINTS]: winner =>
    `${winner} reached the Victory Point goal.`,
  [GAME_OVER_REASONS.TURN_LIMIT]: winner =>
    `${winner} had the most Victory Points after the last turn.`,
  [GAME_OVER_REASONS.SURRENDER]: (_, loser) => `${loser} surrendered.`
};

export const judge = (
  { fighters, kind, isWatched }: Matchup,
  { winner, reason }: FinishedGame
): Verdict => {
  const isNeutral = isWatched || kind === 'sandbox';
  if (winner === null) {
    return {
      outcome: 'draw',
      title: 'Draw',
      reason: REASONS[reason].draw,
      hero: 0,
      isNeutral
    };
  }
  if (isNeutral) {
    const { name } = fighters[winner];
    return {
      outcome: 'victory',
      title: `${name} wins`,
      reason: NEUTRAL_REASONS[reason](name, fighters[1 - winner].name),
      hero: winner,
      isNeutral
    };
  }
  const outcome = winner === 0 ? 'victory' : 'defeat';
  return {
    outcome,
    title: outcome === 'victory' ? 'Victory' : 'Defeat',
    reason: REASONS[reason][outcome],
    hero: 0,
    isNeutral
  };
};
