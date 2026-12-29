import {
  useAuth,
  useAuthedMutation,
  useAuthedQuery
} from '@/auth/composables/useAuth';
import { useMe } from '@/auth/composables/useMe';
import { lobbyRoute } from '@/shared/composables/useHomeRoute';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import { api, GAME_STATUS, type UserId } from '@game/api';
import { useConvexPaginatedQuery } from '@/convex/composables';

const useErrorToast = (title: string) => {
  const { add } = useToast();
  return (error: Error) =>
    add({ title, description: getErrorMessage(error), variant: 'error' });
};

export const useFriends = () => useAuthedQuery(api.friends.list, {});

export const usePendingFriendRequests = () =>
  useAuthedQuery(api.friends.pendingRequests, {});

export const useFriendlyChallenges = () =>
  useAuthedQuery(api.friends.challenges, {});

// a busy player is in a lobby, in matchmaking or in a live game, and can't take part in a challenge
export const useIsBusy = () => {
  const { data: me } = useMe();
  return computed(() => {
    if (!me.value) return true;
    if (me.value.currentLobby) return true;
    if (me.value.currentJoinedMatchmaking) return true;
    const game = me.value.currentGame;
    return (
      !!game &&
      game.status !== GAME_STATUS.FINISHED &&
      game.status !== GAME_STATUS.CANCELLED
    );
  });
};

export const useUnseenFriendNotificationsCount = () => {
  const { data: requests } = usePendingFriendRequests();
  const { data: friends } = useFriends();

  return computed(() => {
    const unseenRequests =
      requests.value?.filter(request => !request.seen).length ?? 0;
    const unreadMessages =
      friends.value?.reduce(
        (total, friend) => total + friend.unreadMessagesCount,
        0
      ) ?? 0;
    return unseenRequests + unreadMessages;
  });
};

export const useSendFriendRequest = (onSuccess?: () => void) => {
  const { add } = useToast();
  return useAuthedMutation(api.friends.sendFriendRequest, {
    onSuccess() {
      // the api doesn't tell whether the user exists, on purpose
      add({ title: 'Friend request sent', variant: 'success' });
      onSuccess?.();
    },
    onError: useErrorToast('Could not send friend request')
  });
};

export const useAcceptFriendRequest = () =>
  useAuthedMutation(api.friends.acceptFriendRequest, {
    onError: useErrorToast('Could not accept friend request')
  });

export const useDeclineFriendRequest = () =>
  useAuthedMutation(api.friends.declineFriendRequest, {
    onError: useErrorToast('Could not decline friend request')
  });

export const useMarkFriendRequestsAsSeen = () =>
  useAuthedMutation(api.friends.markFriendRequestsAsSeen);

export const useRemoveFriend = () =>
  useAuthedMutation(api.friends.removeFriend, {
    onError: useErrorToast('Could not remove friend')
  });

// most recently blocked first
export const useBlockedPlayers = () =>
  useAuthedQuery(api.friends.blockedPlayers, {});

export const useBlockPlayer = () =>
  useAuthedMutation(api.friends.blockPlayer, {
    onError: useErrorToast('Could not block player')
  });

export const useUnblockPlayer = () =>
  useAuthedMutation(api.friends.unblockPlayer, {
    onError: useErrorToast('Could not unblock player')
  });

export const useSendChallenge = () => {
  const { add } = useToast();
  return useAuthedMutation(api.friends.sendChallengeRequest, {
    onSuccess() {
      add({ title: 'Challenge sent', variant: 'success' });
    },
    onError: useErrorToast('Could not send challenge')
  });
};

export const useCancelChallenge = () =>
  useAuthedMutation(api.friends.cancelChallengeRequest, {
    onError: useErrorToast('Could not cancel challenge')
  });

export const useAcceptChallenge = () => {
  const router = useRouter();
  return useAuthedMutation(api.friends.acceptChallengeRequest, {
    onSuccess(data) {
      router.push(lobbyRoute(data.lobbyId));
    },
    onError: useErrorToast('Could not accept challenge')
  });
};

export const useDeclineChallenge = () =>
  useAuthedMutation(api.friends.declineChallengeRequest, {
    onError: useErrorToast('Could not decline challenge')
  });

export const useAcknowledgeDeclinedChallenge = () =>
  useAuthedMutation(api.friends.acknowledgeDeclinedChallenge);

export const CONVERSATION_PAGE_SIZE = 50;

// newest messages first
export const useConversation = (friendId: MaybeRefOrGetter<UserId>) => {
  const { sessionId } = useAuth();
  return useConvexPaginatedQuery(
    api.friends.conversation,
    computed(() => ({
      friendId: toValue(friendId),
      sessionId: sessionId.value
    })),
    { numItems: CONVERSATION_PAGE_SIZE }
  );
};

export const useSendFriendMessage = () =>
  useAuthedMutation(api.friends.sendMessage, {
    onError: useErrorToast('Could not send message')
  });

export const useSendFriendEmote = () =>
  useAuthedMutation(api.friends.sendEmote, {
    onError: useErrorToast('Could not send emote')
  });

export const useMarkConversationAsRead = () =>
  useAuthedMutation(api.friends.markConversationAsRead);
