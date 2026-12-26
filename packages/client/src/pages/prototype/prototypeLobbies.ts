import { MAX_PLAYERS_PER_LOBBY } from '@game/api';
import { LOBBIES, LOBBY_ARRIVAL, PLAYER, type Lobby } from './prototypeData';

// The lobbies the made-up player can see. What a player can do follows the rules of the game: two seats,
// a full lobby is joined as a spectator, a started one can't be joined, and only its owner starts the game.

type Options = {
  /** the player's deck can be played */
  isDeckReady: () => boolean;
  onStart: (duel: { left: string; right: string; isWatched: boolean }) => void;
};

export const isFull = (lobby: Lobby) =>
  lobby.players.length === MAX_PLAYERS_PER_LOBBY;

export const createLobbies = ({ isDeckReady, onStart }: Options) => {
  const lobbies = ref<Lobby[]>(structuredClone(LOBBIES));

  const selectedId = ref<string | null>(LOBBIES[0].id);
  const joinedId = ref<string | null>(null);
  const isCreating = ref(false);
  const find = (id: string | null) =>
    lobbies.value.find(lobby => lobby.id === id) ?? null;
  const joined = computed(() => find(joinedId.value));
  const selected = computed(() =>
    isCreating.value ? null : (joined.value ?? find(selectedId.value))
  );
  const isOwner = computed(() => joined.value?.owner === PLAYER.name);
  const isWatching = computed(
    () => !!joined.value?.spectators.some(({ name }) => name === PLAYER.name)
  );

  // --- password of a protected lobby
  const isAskingPassword = ref(false);
  const password = ref('');
  const isPasswordWrong = ref(false);
  const resetPassword = () => {
    isAskingPassword.value = false;
    password.value = '';
    isPasswordWrong.value = false;
  };

  const select = (id: string) => {
    isCreating.value = false;
    selectedId.value = id;
    resetPassword();
  };

  // --- what the other players do, on a timer
  let timers: ReturnType<typeof setTimeout>[] = [];
  const later = (ms: number, run: () => void) =>
    timers.push(setTimeout(run, ms));
  const clearTimers = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  onScopeDispose(clearTimers);

  const hasDeck = (player: Lobby['players'][number]) =>
    player.name === PLAYER.name ? isDeckReady() : player.hasDeck;
  const isReady = computed(
    () =>
      !!joined.value &&
      isFull(joined.value) &&
      joined.value.players.every(hasDeck)
  );

  const start = () => {
    const lobby = joined.value;
    if (!lobby || !isReady.value) return false;
    clearTimers();
    lobby.status = 'ongoing';
    const [first, second] = lobby.players;
    const isMineSecond = second.name === PLAYER.name;
    onStart({
      left: isMineSecond ? second.name : first.name,
      right: isMineSecond ? first.name : second.name,
      isWatched: isWatching.value
    });
    return true;
  };
  // the owner of someone else's lobby doesn't wait long
  watch([isReady, isOwner], () => {
    if (isReady.value && !isOwner.value) {
      later(2600, () => {
        if (isReady.value) start();
      });
    }
  });

  const join = () => {
    const lobby = selected.value;
    if (!lobby || lobby.status !== 'waiting' || joined.value) return false;
    if (lobby.password && password.value !== lobby.password) {
      isPasswordWrong.value = isAskingPassword.value;
      isAskingPassword.value = true;
      return false;
    }
    resetPassword();
    const seats = isFull(lobby) ? lobby.spectators : lobby.players;
    seats.push({ ...PLAYER, hasDeck: false });
    joinedId.value = lobby.id;
    later(2200, () => {
      for (const player of lobby.players) player.hasDeck = true;
    });
    return true;
  };

  const draft = reactive({ name: `${PLAYER.name}’s lobby`, password: '' });
  const startCreating = () => {
    resetPassword();
    isCreating.value = true;
  };
  const stopCreating = () => {
    isCreating.value = false;
  };
  let nextId = 1;
  const create = () => {
    const name = draft.name.trim();
    if (!name) return false;
    const id = `mine-${nextId++}`;
    lobbies.value.unshift({
      id,
      name,
      owner: PLAYER.name,
      password: draft.password || undefined,
      status: 'waiting',
      hasTimers: true,
      isSandbox: false,
      players: [{ ...PLAYER, hasDeck: false }],
      spectators: []
    });
    isCreating.value = false;
    selectedId.value = id;
    joinedId.value = id;
    const lobby = joined.value!;
    later(3200, () => {
      lobby.players.push({ name: 'Tamsin', avatar: 'zirix', hasDeck: false });
      later(2200, () => {
        lobby.players[1].hasDeck = true;
      });
    });
    return true;
  };

  /** an accepted challenge: a lobby for the two of them, which its owner starts */
  const openPrivate = (
    friend: { name: string; avatar: string },
    isMine: boolean
  ) => {
    const me = { ...PLAYER, hasDeck: false };
    const other = { name: friend.name, avatar: friend.avatar, hasDeck: false };
    const players = isMine ? [me, other] : [other, me];
    const id = `mine-${nextId++}`;
    lobbies.value.unshift({
      id,
      name: `${players[0].name} vs ${players[1].name}`,
      owner: players[0].name,
      isPrivate: true,
      status: 'waiting',
      hasTimers: true,
      isSandbox: false,
      players,
      spectators: []
    });
    stopCreating();
    resetPassword();
    selectedId.value = id;
    joinedId.value = id;
    const lobby = joined.value!;
    later(2600, () => {
      for (const player of lobby.players) player.hasDeck = true;
    });
  };

  const leave = () => {
    const lobby = joined.value;
    if (!lobby) return;
    clearTimers();
    // a lobby doesn't outlive its owner, and nobody else sees a private one
    if (isOwner.value || lobby.isPrivate) {
      lobbies.value = lobbies.value.filter(({ id }) => id !== lobby.id);
      selectedId.value = lobbies.value[0]?.id ?? null;
    } else {
      const isOther = ({ name }: { name: string }) => name !== PLAYER.name;
      lobby.players = lobby.players.filter(isOther);
      lobby.spectators = lobby.spectators.filter(isOther);
      lobby.status = 'waiting';
    }
    joinedId.value = null;
  };

  /** the list is live: someone opens a lobby while it is being looked at */
  let hasArrived = false;
  const visit = () => {
    if (hasArrived) return;
    hasArrived = true;
    setTimeout(() => {
      lobbies.value.push(structuredClone(LOBBY_ARRIVAL));
    }, 5000);
  };

  return {
    lobbies,
    selected,
    select,
    joined,
    isOwner,
    isWatching,
    isReady,
    hasDeck,
    isCreating,
    startCreating,
    stopCreating,
    draft,
    create,
    openPrivate,
    join,
    leave,
    start,
    isAskingPassword,
    password,
    isPasswordWrong,
    resetPassword,
    visit
  };
};
