import { useAuthedQuery } from '@/auth/composables/useAuth';
import { api, COSMETIC_KINDS } from '@game/api';

/** Everybody has the default board, that isn't one of them. */
export const useMyBoardSkins = () => {
  const { data, isLoading } = useAuthedQuery(api.cosmetics.mine, {});
  const boughtIds = computed(() =>
    (data.value ?? [])
      .filter(({ kind }) => kind === COSMETIC_KINDS.BOARD_SKIN)
      .map(({ itemId }) => itemId)
  );

  return {
    isLoading,
    ownsBoardSkin: (skinId: string) => boughtIds.value.includes(skinId)
  };
};
