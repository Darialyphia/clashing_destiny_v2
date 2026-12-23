import type { ComputedRef } from 'vue';
import { useGameState, useGameUi } from '../../composables/useGameClient';
import type { BoardSpaceViewModel } from '@game/engine/src/client/view-models/board-space.model';
import { INTERACTION_STATES } from '@game/engine/src/game/game.enums';

const DRAG_THRESHOLD_PX = 30;
const SHAKE_DURATION_MS = 600;
const MESSAGE_DURATION_MS = 2000;

export const useBoardCardDragSelection = (
  cell: Ref<BoardSpaceViewModel>,
  canSelectUnit: ComputedRef<boolean>,
  cannotSelectReason: ComputedRef<string | null>
) => {
  const ui = useGameUi();
  const state = useGameState();

  let startX = 0;
  let startY = 0;

  const isShaking = ref(false);
  // the reason at the time of the click: the click itself can change the game state,
  // eg. picking a target hands priority to the opponent
  const message = ref<string | null>(null);
  let shakeTimeout: ReturnType<typeof setTimeout> | null = null;
  let messageTimeout: ReturnType<typeof setTimeout> | null = null;

  const triggerShake = (reason: string) => {
    if (shakeTimeout) clearTimeout(shakeTimeout);
    if (messageTimeout) clearTimeout(messageTimeout);

    isShaking.value = true;
    message.value = reason;

    shakeTimeout = setTimeout(() => {
      isShaking.value = false;
      shakeTimeout = null;
    }, SHAKE_DURATION_MS);

    messageTimeout = setTimeout(() => {
      message.value = null;
      messageTimeout = null;
    }, MESSAGE_DURATION_MS);
  };

  const onMousemove = (e: MouseEvent) => {
    if (!cell.value.card) return;
    const deltaY = Math.abs(startY - e.clientY);
    const deltaX = Math.abs(startX - e.clientX);
    if (deltaY >= DRAG_THRESHOLD_PX || deltaX >= DRAG_THRESHOLD_PX) {
      ui.value.select(cell.value.card);
      document.body.removeEventListener('mousemove', onMousemove);
    }
  };

  const onMousedown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    if (!canSelectUnit.value) {
      if (cannotSelectReason.value) triggerShake(cannotSelectReason.value);
      return;
    }
    startX = e.clientX;
    startY = e.clientY;

    document.body.addEventListener('mousemove', onMousemove);
  };

  const onMouseup = () => {
    document.body.removeEventListener('mousemove', onMousemove);
  };

  ui.value.onReset(() => {
    document.body.removeEventListener('mousemove', onMousemove);
  });

  return {
    onMousedown,
    onMouseup,
    isShaking: computed(
      () =>
        isShaking.value &&
        state.value.interaction.state === INTERACTION_STATES.IDLE
    ),
    message
  };
};
