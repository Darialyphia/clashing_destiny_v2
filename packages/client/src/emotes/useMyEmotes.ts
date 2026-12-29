import { api, canUseEmote, EMOTE_IDS } from '@game/api';
import { useAuthedQuery } from '@/auth/composables/useAuth';

/** The emotes that the player can send: the free ones, and those they own. */
export const useMyEmotes = () => {
  const { data } = useAuthedQuery(api.cosmetics.mine, {});
  return computed(() =>
    EMOTE_IDS.filter(id => canUseEmote(id, data.value ?? []))
  );
};
