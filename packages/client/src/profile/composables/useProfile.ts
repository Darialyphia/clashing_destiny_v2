import { useAuth, useAuthedQuery } from '@/auth/composables/useAuth';
import { api, GAME_TYPES, type GameType } from '@game/api';
import { useConvexPaginatedQuery } from '@/convex/composables';

export const useProfile = (slug: MaybeRefOrGetter<string>) =>
  useAuthedQuery(
    api.profiles.bySlug,
    computed(() => ({ slug: toValue(slug) }))
  );

export const MATCH_HISTORY_PAGE_SIZE = 20;

// most recently finished games first; only call it when the profile allows it
export const useMatchHistory = (slug: MaybeRefOrGetter<string>) => {
  const { sessionId } = useAuth();
  return useConvexPaginatedQuery(
    api.profiles.matchHistory,
    computed(() => ({ slug: toValue(slug), sessionId: sessionId.value })),
    { numItems: MATCH_HISTORY_PAGE_SIZE }
  );
};

export const GAME_TYPE_LABELS: Record<GameType, string> = {
  [GAME_TYPES.MATCHMAKING]: 'Matchmaking',
  [GAME_TYPES.LOBBY]: 'Lobby',
  [GAME_TYPES.FRIENDLY_CHALLENGE]: 'Friendly challenge'
};
