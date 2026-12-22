import { useEventListener } from '@vueuse/core';
import { useKeyboardControl } from '@/shared/composables/useKeyboardControl';
import { useSettingsStore } from '@/shared/composables/useSettings';
import { useGameUi, useMyPlayer, useOpponentPlayer } from './useGameClient';
import { useIsGameCovered } from './useGameCover';

export type InspectedPile = {
  playerId: string;
  pile: 'discardPile' | 'banishPile';
};

/**
 * The discard or banish pile the player is looking at, toggled from the player infos or the keyboard.
 */
export const useInspectedPile = () => {
  const { settings } = useSettingsStore();
  const ui = useGameUi();
  const myPlayer = useMyPlayer();
  const opponent = useOpponentPlayer();

  // stays set once closed, for the closing animation to still have something to display
  const inspectedPile = ref<InspectedPile | null>(null);
  const isOpened = ref(false);

  const isGameCovered = useIsGameCovered();
  watch(isGameCovered, isCovered => {
    if (isCovered) isOpened.value = false;
  });

  const toggle = (playerId: string, pile: InspectedPile['pile']) => {
    if (isGameCovered.value) return;
    const isSamePile =
      inspectedPile.value?.playerId === playerId &&
      inspectedPile.value.pile === pile;
    isOpened.value = !(isOpened.value && isSamePile);
    inspectedPile.value = { playerId, pile };
  };

  const shortcuts = [
    ['toggleDiscardPile', myPlayer, 'discardPile'],
    ['toggleOpponentDiscardPile', opponent, 'discardPile'],
    ['toggleBanishPile', myPlayer, 'banishPile'],
    ['toggleOpponentBanishPile', opponent, 'banishPile']
  ] as const;
  shortcuts.forEach(([binding, player, pile]) => {
    useKeyboardControl(
      'keydown',
      () => settings.bindings[binding].control,
      () => {
        if (!ui.value.displayedElements.playerInfos) return;
        // another modal is in the way, like the mulligan: both would overlap
        if (!isOpened.value && document.querySelector('[role="dialog"]'))
          return;
        toggle(player.value.id, pile);
      }
    );
  });

  // Escape also opens the game menu: while a pile is opened, it only closes it
  useEventListener(
    'keydown',
    e => {
      if (e.code !== 'Escape' || !isOpened.value) return;
      e.stopPropagation();
      isOpened.value = false;
    },
    { capture: true }
  );

  return { inspectedPile, isOpened, toggle };
};
