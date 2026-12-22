import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import { useFxEvent, useGameUi } from './useGameClient';
import type { BoardSpaceViewModel } from '@game/engine/src/client/view-models/board-space.model';
import { usePlaySound } from '@/shared/composables/useSoundEffect';

/**
 * Animates a minion summoned on a space by an effect.
 * A played one is animated by its own card instead, once it is done being played (see useBoardCardFx).
 */
export const useCardSummonFx = (
  cell: Ref<BoardSpaceViewModel>,
  playFx: (card: HTMLElement) => Promise<void> | undefined
) => {
  const ui = useGameUi();
  const isSummoningUnit = ref(false);
  const playSound = usePlaySound();

  useFxEvent(FX_EVENTS.MINION_SUMMONED, async event => {
    if (event.isPlayed || event.position.id !== cell.value.id) return;

    // the minion is already in the state, but its card is only rendered now
    isSummoningUnit.value = true;
    await nextTick();
    const el = ui.value.DOMSelectors.cardOnBoard(event.card.id).element;
    if (el) {
      playSound(event.card.sounds?.play ?? 'play-card-2');
      await playFx(el);
    }
    isSummoningUnit.value = false;
  });

  return { isSummoningUnit };
};
