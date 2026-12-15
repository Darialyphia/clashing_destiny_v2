import { useAuthedQuery } from '@/auth/composables/useAuth';
import { api, COSMETIC_KINDS } from '@game/api';
import { DEFAULT_CARD_SKIN } from '@game/engine/src/card/card-skins';

export const useMyCardSkins = () => {
  const { data, isLoading } = useAuthedQuery(api.cosmetics.mine, {});
  const boughtIds = computed(() =>
    (data.value ?? [])
      .filter(({ kind }) => kind === COSMETIC_KINDS.CARD_SKIN)
      .map(({ itemId }) => itemId)
  );

  return {
    isLoading,
    ownsCardSkin: (skinId: string) =>
      skinId === DEFAULT_CARD_SKIN.id || boughtIds.value.includes(skinId)
  };
};
