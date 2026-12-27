import { useKeyboardControl } from '@/shared/composables/useKeyboardControl';
import { useSettingsStore } from '@/shared/composables/useSettings';
import type { BattleParts } from '../useBattleParts';

const PILES = [
  ['toggleDiscardPile', 'mine', 'discardPile'],
  ['toggleOpponentDiscardPile', 'theirs', 'discardPile'],
  ['toggleBanishPile', 'mine', 'banishPile'],
  ['toggleOpponentBanishPile', 'theirs', 'banishPile']
] as const;

/** Opens the piles with the keyboard. */
export const useLiveShortcuts = ({
  panels,
  choices
}: Pick<BattleParts, 'panels' | 'choices'>) => {
  const { settings } = useSettingsStore();
  for (const [binding, side, pile] of PILES) {
    useKeyboardControl(
      'keydown',
      () => settings.bindings[binding].control,
      () => {
        if (choices.current.value) return;
        const open = panels.pile.value;
        if (open?.side === side && open.pile === pile) panels.close();
        else panels.openPile(side, pile);
      }
    );
  }
};
