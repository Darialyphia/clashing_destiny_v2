import { useConvexQuery } from '@/convex/composables';
import { api, type GameId } from '@game/api';
import type { Nullable } from '@game/shared';

/** Public, as replays are: no account is needed. */
export const useGameInfos = (gameId: Ref<Nullable<GameId>>) => {
  return useConvexQuery(
    api.games.infosById,
    computed(() => ({ gameId: gameId.value! })),
    { enabled: computed(() => !!gameId.value) }
  );
};
