import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import { useGameState, useMyPlayer } from './useGameClient';

/**
 * Log entries keep the card view model of when they were logged, which goes stale:
 * resolve the current one to know whether the viewer may see the card now.
 */
export const useBattleLogCardVisibility = () => {
  const state = useGameState();
  const myPlayer = useMyPlayer();

  const resolve = (card: CardViewModel) =>
    (state.value.entities[card.id] as CardViewModel | undefined) ?? card;

  // an opponent's card in hand or a face down secret
  const isHidden = (card: CardViewModel) => {
    // already seen when it was logged, even if it went back to the hand since
    if (card.isRevealed) return false;
    const current = resolve(card);
    return !current.isRevealed && current.player.id !== myPlayer.value?.id;
  };

  return { resolve, isHidden };
};
