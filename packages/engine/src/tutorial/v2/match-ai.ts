import { waitFor } from '@game/shared';
import { AISystem } from '../../ai/ai.system';
import type { TutorialContext } from './tutorial';

const CLIENT_CHECK_INTERVAL_MS = 50;

export type MatchAiOptions = {
  // see AISystemOptions
  mistakeChance?: number;
  // how long the player has to look at the board, once it shows the last move, before the AI's
  delayMs?: number;
};

/**
 * The AI of the real game as the opponent of a whole match, where startTutorialAi plays a predictable one.
 * Its moves are inputs like any other, so a retry can replay them.
 * Call the returned function in the step's teardown: a retry creates a new game, and an AI started on it again.
 */
export const startMatchAi = (
  { game, client }: TutorialContext,
  { mistakeChance, delayMs = 700 }: MatchAiOptions = {}
) => {
  let isStopped = false;
  const ai = new AISystem(game, game.playerSystem.player2.id, {
    mistakeChance,
    minMoveDuration: 0,
    async beforeMove() {
      // an animation can last longer than any fixed delay
      while (!client.isUpToDate && !isStopped) await waitFor(CLIENT_CHECK_INTERVAL_MS);
      await waitFor(delayMs);
    }
  });
  ai.initialize();
  // the game may already be waiting for it
  void ai.act();

  return () => {
    isStopped = true;
    ai.shutdown();
  };
};
