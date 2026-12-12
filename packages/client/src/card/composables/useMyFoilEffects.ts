import { useAuthedQuery } from '@/auth/composables/useAuth';
import { api, COSMETIC_KINDS } from '@game/api';
import { DEFAULT_FOIL_EFFECT } from '@game/engine/src/card/foil-effects';

export const useMyFoilEffects = () => {
  const { data, isLoading } = useAuthedQuery(api.cosmetics.mine, {});
  const boughtIds = computed(() =>
    (data.value ?? [])
      .filter(({ kind }) => kind === COSMETIC_KINDS.FOIL_EFFECT)
      .map(({ itemId }) => itemId)
  );

  return {
    isLoading,
    ownsFoilEffect: (effectId: string) =>
      effectId === DEFAULT_FOIL_EFFECT.id || boughtIds.value.includes(effectId),
    /** without the default one, that everybody has */
    hasBoughtFoilEffects: computed(() => boughtIds.value.length > 0)
  };
};
