import { GAME_STATUS, type GameInfos, type GameStatus } from '@game/api';
import type { Nullable } from '@game/shared';
import type { VersusPlayer } from '../components/VersusScreen.vue';
import { provideGameIntro } from './useGameIntro';

const STATUS_TEXTS: Partial<Record<GameStatus, string>> = {
  [GAME_STATUS.INITIALIZING]: 'Preparing the battle',
  [GAME_STATUS.WAITING_FOR_PLAYERS]: 'Waiting for players',
  [GAME_STATUS.ONGOING]: 'Joining the battle'
};

/**
 * State of the versus screen shown while a game loads: it stays up until the game is ready,
 * then disappears once its gate opening animation is over.
 */
export const useVersusScreen = ({
  gameId,
  gameInfos,
  status,
  leftPlayerId
}: {
  gameId: Ref<Nullable<string>>;
  gameInfos: Ref<Nullable<GameInfos>>;
  status: Ref<Nullable<GameStatus>>;
  // the player shown on the left, the first player of the game when not given
  leftPlayerId: Ref<Nullable<string>>;
}) => {
  const isGameReady = ref(false);
  const isVisible = ref(true);
  provideGameIntro(isVisible);

  // a new game gets its own versus screen
  watch(gameId, (newId, oldId) => {
    if (!oldId || newId === oldId) return;
    isGameReady.value = false;
    isVisible.value = true;
  });

  const players = computed<Nullable<[VersusPlayer, VersusPlayer]>>(() => {
    if (!gameInfos.value || gameInfos.value.players.length < 2) return null;

    const [first, second] = gameInfos.value.players;
    const [left, right] =
      second.user.id === leftPlayerId.value ? [second, first] : [first, second];

    const toVersusPlayer = (player: typeof first): VersusPlayer => ({
      username: player.user.username,
      factionId: player.user.deck.factionId
    });
    return [toVersusPlayer(left), toVersusPlayer(right)];
  });

  const statusText = computed(() =>
    status.value ? STATUS_TEXTS[status.value] : undefined
  );

  return { players, statusText, isGameReady, isVisible };
};
