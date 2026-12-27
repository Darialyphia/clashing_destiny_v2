import type { InjectionKey } from 'vue';
import { useEventListener } from '@vueuse/core';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { usePlaySound } from '@/shared/composables/useSoundEffect';
import type { BattleSide } from './battle';
import type { CardDetailsState } from './useCardDetails';
import type { Choices } from './useChoices';

export type PileId = 'discardPile' | 'banishPile';
export type OpenPile = { side: BattleSide; pile: PileId };

/** What the player opens over the board to look at, one at a time: the log, or a pile of cards. */
const makePanels = (details: CardDetailsState, choices: Choices) => {
  const playSound = usePlaySound();
  const isLogOpen = ref(false);
  const pile = shallowRef<OpenPile | null>(null);

  const close = () => {
    if (!isLogOpen.value && !pile.value) return;
    details.close();
    isLogOpen.value = false;
    pile.value = null;
  };
  useEventListener(
    window,
    'keydown',
    event => {
      if (event.key !== 'Escape' || (!isLogOpen.value && !pile.value)) return;
      // it isn't meant for the menu
      event.stopPropagation();
      close();
    },
    { capture: true }
  );
  // the player is asked for something
  watch(choices.current, request => {
    if (request) close();
  });

  return {
    isLogOpen,
    pile,
    close,
    toggleLog: () => {
      const wasOpen = isLogOpen.value;
      close();
      isLogOpen.value = !wasOpen;
      playSound('select');
    },
    openPile: (side: BattleSide, id: PileId) => {
      details.close();
      isLogOpen.value = false;
      pile.value = { side, pile: id };
      playSound('select');
    }
  };
};

export type Panels = ReturnType<typeof makePanels>;
const PANELS_KEY = Symbol('panels') as InjectionKey<Panels>;

export const providePanels = (details: CardDetailsState, choices: Choices) => {
  const panels = makePanels(details, choices);
  provide(PANELS_KEY, panels);
  return panels;
};
export const usePanels = () => useSafeInject(PANELS_KEY);
