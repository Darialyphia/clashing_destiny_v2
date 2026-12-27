import type { InjectionKey } from 'vue';
import {
  api,
  LOBBY_STATUS,
  LOBBY_USER_ROLES,
  MAX_PLAYERS_PER_LOBBY,
  type LobbyDetails,
  type LobbyId
} from '@game/api';
import { useAuthedQuery } from '@/auth/composables/useAuth';
import { useMe } from '@/auth/composables/useMe';
import { usePlay, usePlayAction } from '@/client-v2/composables/usePlay';
import {
  useChangeLobbyRole,
  useCreateLobby,
  useJoinLobby,
  useLeaveLobby,
  useSelectLobbyDeck,
  useStartLobby,
  useUpdateLobbyOptions
} from '@/lobby/composables/useLobby';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';

export type LobbyPlayer = LobbyDetails['players'][number];

export const isFull = (lobby: LobbyDetails) =>
  lobby.players.length >= MAX_PLAYERS_PER_LOBBY;
export const isWaiting = ({ status }: Pick<LobbyDetails, 'status'>) =>
  status === LOBBY_STATUS.WAITING_FOR_PLAYERS;

/** The lobby the page is about is in its URL: `?lobby=<id>`. */
const createLobbies = () => {
  const route = useRoute<'ClientV2Lobbies'>();
  const router = useRouter();
  const { data: me } = useMe();
  const { deck, queue } = usePlay();
  const { add: addToast } = useToast();
  const showError = (title: string, error?: Error | null) =>
    addToast({
      title,
      description: error ? getErrorMessage(error) : undefined,
      variant: 'error'
    });

  const { data: lobbies, error: listError } = useAuthedQuery(
    api.lobbies.list,
    {}
  );

  // --- the one that is shown: a player can only be in one, and sees nothing else until they leave it
  const isCreating = ref(false);
  const joinedId = computed(() => me.value?.currentLobby?.id ?? null);
  const selectedId = computed(() => {
    if (joinedId.value) return joinedId.value;
    return isCreating.value ? null : ((route.query.lobby as LobbyId) ?? null);
  });
  const { data: details, error: detailsError } = useAuthedQuery(
    api.lobbies.byId,
    computed(() => ({ lobbyId: selectedId.value! })),
    { enabled: computed(() => !!selectedId.value) }
  );
  const lobby = computed(() =>
    details.value?.id === selectedId.value ? details.value : null
  );
  const show = (id?: string) =>
    router.replace({ query: id ? { lobby: id } : {} });
  const select = (id: LobbyId) => {
    isCreating.value = false;
    void show(id);
  };
  // there is always one to look at, and the one that was closes without leaving a hole
  const isGone = computed(() => !!detailsError.value && !joinedId.value);
  watch(
    [lobbies, () => route.query.lobby, isGone],
    () => {
      if (!lobbies.value || (route.query.lobby && !isGone.value)) return;
      const next = lobbies.value.find(
        other => isWaiting(other) && other.id !== route.query.lobby
      );
      if (next || isGone.value) void show(next?.id);
    },
    { immediate: true }
  );

  // --- what the player is in it
  const isJoined = computed(
    () => !!lobby.value && lobby.value.id === joinedId.value
  );
  const isOwner = computed(
    () => isJoined.value && lobby.value!.ownerId === me.value!.id
  );
  const owner = computed(() => {
    const { players = [], spectators = [], ownerId } = lobby.value ?? {};
    return [...players, ...spectators].find(({ userId }) => userId === ownerId);
  });
  const mySeat = computed(() =>
    lobby.value?.players.find(({ userId }) => userId === me.value?.id)
  );
  const isWatching = computed(() => isJoined.value && !mySeat.value);
  const isReady = computed(
    () =>
      isJoined.value &&
      isFull(lobby.value!) &&
      lobby.value!.players.every(({ deckId }) => deckId)
  );

  // --- the deck next to Play is the one that is brought to the table
  const playableDeckId = computed(() =>
    deck.value && !deck.value.problem ? deck.value.id : undefined
  );
  const { mutate: selectDeck, error: deckError } = useSelectLobbyDeck();
  watch(
    [playableDeckId, () => mySeat.value?.deckId, () => mySeat.value?.id],
    async () => {
      if (!mySeat.value || !isWaiting(lobby.value!)) return;
      if (mySeat.value.deckId === playableDeckId.value) return;
      const lobbyId = lobby.value!.id;
      if (await selectDeck({ lobbyId, deckId: playableDeckId.value })) return;
      showError('Your deck couldn’t be chosen', deckError.value);
    },
    { immediate: true }
  );

  // --- entering and leaving
  const isAskingPassword = ref(false);
  const isPasswordWrong = ref(false);
  const password = ref('');
  const resetPassword = () => {
    isAskingPassword.value = false;
    isPasswordWrong.value = false;
    password.value = '';
  };
  watch(selectedId, resetPassword);

  // someone in the queue would be taken out of the lobby by the game it finds
  const canEnter = computed(
    () => !!me.value && !joinedId.value && !queue.value
  );
  const {
    mutate: sendJoin,
    error: joinError,
    isLoading: isJoining
  } = useJoinLobby();
  /** resolves to false when the player isn't let in */
  const join = async () => {
    if (!lobby.value || !canEnter.value || isJoining.value) return false;
    if (lobby.value.needsPassword && !isAskingPassword.value) {
      isAskingPassword.value = true;
      return false;
    }
    const isIn = !!(await sendJoin({
      lobbyId: lobby.value.id,
      password: password.value || undefined
    }));
    if (isIn) resetPassword();
    else if (isAskingPassword.value) isPasswordWrong.value = true;
    else showError('You couldn’t join this lobby', joinError.value);
    return isIn;
  };

  const {
    mutate: sendCreate,
    error: createError,
    isLoading: isOpening
  } = useCreateLobby();
  const create = async (draft: { name: string; password: string }) => {
    const settings = {
      name: draft.name.trim(),
      password: draft.password || undefined
    };
    if (!settings.name || isOpening.value || isJoining.value) return;
    const created = await sendCreate(settings);
    if (!created) {
      showError('The lobby couldn’t be created', createError.value);
      return;
    }
    // creating it doesn't seat its owner
    const { lobbyId } = created;
    if (!(await sendJoin({ lobbyId, password: settings.password }))) {
      showError('You couldn’t join your lobby', joinError.value);
    }
    isCreating.value = false;
    void show(lobbyId);
  };

  const {
    mutate: sendLeave,
    error: leaveError,
    isLoading: isLeaving
  } = useLeaveLobby();
  /** also set while the server answers, so that leaving isn't mistaken for a lobby that closed */
  let hasLeft = false;
  const leave = async () => {
    if (!isJoined.value || isLeaving.value) return;
    hasLeft = true;
    if (await sendLeave({ lobbyId: lobby.value!.id })) return;
    hasLeft = false;
    showError('You couldn’t leave the lobby', leaveError.value);
  };
  const lastJoined = shallowRef<LobbyDetails | null>(null);
  watchEffect(() => {
    if (isJoined.value) lastJoined.value = lobby.value;
  });
  watch(joinedId, (id, previousId) => {
    if (!id && previousId && !hasLeft && lastJoined.value) {
      if (isWaiting(lastJoined.value)) {
        addToast({ title: `${lastJoined.value.name} was closed` });
      }
    }
    hasLeft = false;
  });

  const { mutate: changeRole, error: roleError } = useChangeLobbyRole();
  /** from a seat to the spectators, or back */
  const setWatching = async (isWatching: boolean) => {
    const isDone = await changeRole({
      lobbyId: lobby.value!.id,
      targetUserId: me.value!.id,
      newRole: isWatching ? LOBBY_USER_ROLES.SPECTATOR : LOBBY_USER_ROLES.PLAYER
    });
    if (!isDone) showError('You couldn’t change seats', roleError.value);
  };

  // --- the game
  const { mutate: updateOptions, error: optionsError } =
    useUpdateLobbyOptions();
  const setOptions = async (options: Partial<LobbyDetails['options']>) => {
    const { id: lobbyId, options: current } = lobby.value!;
    const isDone = await updateOptions({
      lobbyId,
      options: { ...current, ...options }
    });
    if (!isDone) showError('The options weren’t saved', optionsError.value);
  };
  const {
    mutate: sendStart,
    error: startError,
    isLoading: isStarting
  } = useStartLobby();
  const start = async () => {
    if (await sendStart({ lobbyId: lobby.value!.id })) return;
    showError('The game couldn’t start', startError.value);
  };
  // the players are taken to their game from everywhere: see useCurrentGameRedirect
  const watchGame = () => {
    const id = lobby.value?.gameId;
    if (id) void router.push({ name: 'ClientV2Watch', params: { id } });
  };
  watch(
    () => isWatching.value && lobby.value?.status,
    (status, previous) => {
      // only when it starts: coming back from the game doesn't lead there again
      if (status === LOBBY_STATUS.ONGOING && previous) watchGame();
    }
  );

  usePlayAction(() => {
    if (isCreating.value && !joinedId.value) {
      // the form has its own button to go on
      return {
        label: 'Cancel',
        isQuiet: true,
        run() {
          isCreating.value = false;
        }
      };
    }
    if (isAskingPassword.value) {
      return { label: 'Cancel', isQuiet: true, run: resetPassword };
    }
    if (!lobby.value) {
      return {
        label: 'Create',
        isQuiet: true,
        isDisabled: !canEnter.value,
        run() {
          isCreating.value = true;
        }
      };
    }
    if (!isWaiting(lobby.value)) {
      if (isWatching.value && lobby.value.gameId) {
        return { label: 'Watch', run: watchGame };
      }
      return {
        label: isJoined.value ? 'Starting…' : 'In game',
        isDisabled: true,
        run() {}
      };
    }
    if (isOwner.value) {
      return {
        label: 'Start',
        hasDeck: !!mySeat.value,
        isDisabled: !isReady.value || isStarting.value,
        run() {
          void start();
          return true;
        }
      };
    }
    if (isJoined.value) {
      return {
        label: 'Leave',
        hasDeck: !!mySeat.value,
        isQuiet: true,
        isDisabled: isLeaving.value,
        run: () => void leave()
      };
    }
    return {
      label: isFull(lobby.value) ? 'Watch' : 'Join',
      hasDeck: !isFull(lobby.value),
      isDisabled: !canEnter.value || isJoining.value,
      run: () => void join()
    };
  });

  return {
    lobbies,
    listError,
    lobby,
    select,
    joinedId,
    isJoined,
    isOwner,
    owner,
    isWatching,
    isReady,
    canEnter,
    isCreating,
    create,
    isOpening,
    join,
    isJoining,
    leave,
    setWatching,
    setOptions,
    isAskingPassword,
    password,
    isPasswordWrong
  };
};

type Lobbies = ReturnType<typeof createLobbies>;
const LOBBIES_KEY = Symbol('client_v2_lobbies') as InjectionKey<Lobbies>;

export const provideLobbies = () => {
  const lobbies = createLobbies();
  provide(LOBBIES_KEY, lobbies);
  return lobbies;
};
export const useLobbies = () => useSafeInject(LOBBIES_KEY);
