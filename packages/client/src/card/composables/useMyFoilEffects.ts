import { useAuthedQuery } from '@/auth/composables/useAuth';
import { api } from '@game/api';
import { DEFAULT_FOIL_EFFECT } from '@game/engine/src/card/foil-effects';

export const useMyFoilEffects = () => {
  const { data, isLoading } = useAuthedQuery(api.cards.myFoilEffects, {});

  return {
    isLoading,
    ownsFoilEffect: (effectId: string) =>
      effectId === DEFAULT_FOIL_EFFECT.id ||
      !!data.value?.some(ownedId => ownedId === effectId),
    /** without the default one, that everybody has */
    hasBoughtFoilEffects: computed(() => !!data.value?.length)
  };
};
