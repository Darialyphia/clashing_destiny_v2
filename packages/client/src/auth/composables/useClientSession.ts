import { ONLINE_ROOM_ID } from '@game/api';
import { useFriendlyChallengeNotifications } from '@/friend/composables/useFriendlyChallengeNotifications';
import { useCheckIn } from '@/player/composables/useCheckIn';
import { usePresenceHeartbeat } from '@/presence/composables/usePresence';
import { useAuth } from './useAuth';
import { useCurrentGameRedirect, useMe } from './useMe';

/** What a logged in player needs wherever they are in the client: shared by the current UI and its revamp. */
export const useClientSession = (
  options?: Parameters<typeof useFriendlyChallengeNotifications>[0]
) => {
  const auth = useAuth();
  const { error } = useMe();
  watch(error, err => {
    if (err) {
      auth.sessionId.value = null;
    }
  });

  useCurrentGameRedirect();
  useFriendlyChallengeNotifications(options);
  useCheckIn();
  // shows the player as online to their friends
  usePresenceHeartbeat(ONLINE_ROOM_ID);
};
