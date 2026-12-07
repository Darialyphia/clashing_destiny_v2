import { computed } from 'vue';
import type { BoosterPackId } from '@game/api';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import {
  useOpenBoosterPack,
  useUnopenedBoosterPacks
} from '@/card/composables/useBoosterPackApi';
import type { BoosterPackSource } from './packOpener.types';

/** The real packs of the player, opened through Convex. */
export const useConvexPackSource = (): BoosterPackSource => {
  const { data: unopenedPacks } = useUnopenedBoosterPacks();
  const { mutate: openPack, error } = useOpenBoosterPack();

  return {
    packs: computed(() =>
      unopenedPacks.value?.packs.map(pack => ({
        id: pack.id,
        icon: pack.icon
      }))
    ),
    async open(packId) {
      const result = await openPack({ packId: packId as BoosterPackId });
      // The mutation resolves to undefined on error.
      if (!result)
        throw error.value ?? new Error('Could not open this booster pack');
      return {
        packId: result.packId,
        cards: result.cards.map(card => ({
          blueprint: CARDS_DICTIONARY[card.blueprintId],
          isFoil: card.isFoil
        }))
      };
    }
  };
};
