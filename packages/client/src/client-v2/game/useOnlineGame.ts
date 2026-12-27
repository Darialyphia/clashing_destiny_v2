import { GAME_STATUS, GAME_TYPES, type GameId } from '@game/api';
import type { GameStatus } from '@game/api';
import { GAME_OVER_REASONS } from '@game/engine/src/game/game.enums';
import type { Nullable } from '@game/shared';
import { useMe } from '@/auth/composables/useMe';
import { useDecks } from '@/card/composables/useDecks';
import { useGameInfos } from '@/game/composables/useGameInfos';
import { describeDeck } from '../composables/usePlay';
import { deckFighter, factionFighter, type Fighters } from './fighters';
import {
  toResult,
  type GoldReward,
  type RatingChange,
  type Result
} from './outcome';
import { useGameRun } from './useGameRun';

const STATUS_TEXTS: Partial<Record<GameStatus, string>> = {
  [GAME_STATUS.INITIALIZING]: 'Preparing the battle',
  [GAME_STATUS.WAITING_FOR_PLAYERS]: 'Waiting for the other player',
  [GAME_STATUS.ONGOING]: 'Joining the battle'
};
/** The server knows a game is over before the board is done showing how: past this, the board is not going to. */
const LAST_FX_MS = 10_000;

const deckKey = (cards: { blueprintId: string }[]) =>
  cards
    .map(({ blueprintId }) => blueprintId)
    .sort()
    .join();

/** A game on the server, played or watched, from its players meeting to its end. */
export const useOnlineGame = ({
  gameId,
  status,
  leftPlayerId
}: {
  gameId: GameId;
  /** the game's own one when not given */
  status?: Ref<Nullable<GameStatus>>;
  /** the first player of the game when not given */
  leftPlayerId: Ref<Nullable<string>>;
}) => {
  const { data: me } = useMe();
  const { data: decks, isLoading: areDecksLoading } = useDecks();
  const { data: infos, error } = useGameInfos(ref(gameId));
  const run = useGameRun();

  const gameStatus = computed(
    () => status?.value ?? infos.value?.status ?? null
  );
  const isFinished = computed(
    () => infos.value?.status === GAME_STATUS.FINISHED
  );

  // --- who plays
  const players = computed(() => {
    if (!infos.value || infos.value.players.length < 2) return null;
    const [first, second] = infos.value.players;
    return second.user.id === leftPlayerId.value
      ? [second, first]
      : [first, second];
  });
  const myself = computed(() =>
    infos.value?.players.find(({ user }) => user.id === me.value?.id)
  );
  const fighters = computed<Fighters | null>(() => {
    // the minion of the player's deck would change once the decks are there
    if (!players.value || (myself.value && areDecksLoading.value)) return null;
    return players.value.map(player => {
      const { username, deck } = player.user;
      if (player !== myself.value) return factionFighter(player);
      const key = deckKey(deck.cards);
      const own = decks.value?.find(
        ({ cards }) =>
          key === deckKey(cards.flatMap(card => Array(card.copies).fill(card)))
      );
      return deckFighter(
        username,
        describeDeck(own ?? { ...deck, name: '', coverBlueprintId: null })
      );
    }) as Fighters;
  });

  // --- the board. The game server creates the room while the game initializes: it can't be joined before
  const isBoardOpen = ref(false);
  watchEffect(() => {
    if (
      gameStatus.value === GAME_STATUS.WAITING_FOR_PLAYERS ||
      gameStatus.value === GAME_STATUS.ONGOING
    ) {
      isBoardOpen.value = true;
    }
  });
  const statusText = computed(() =>
    gameStatus.value ? STATUS_TEXTS[gameStatus.value] : undefined
  );

  // --- how it ended: told by the board, or by the server when the player comes back to a finished game
  const isBoardSilent = ref(false);
  let timeout: ReturnType<typeof setTimeout>;
  watch(
    isFinished,
    value => {
      if (!value) return;
      if (!run.isReady.value) {
        isBoardSilent.value = true;
        return;
      }
      timeout = setTimeout(() => {
        isBoardSilent.value = true;
      }, LAST_FX_MS);
    },
    { immediate: true }
  );
  onScopeDispose(() => clearTimeout(timeout));

  const result = computed<Result | null>(() => {
    if (!players.value) return null;
    const leftId = players.value[0].user.id;
    if (run.ending.value) return toResult(run.ending.value, leftId);
    if (!isBoardSilent.value) return null;
    const { winnerId, endReason } = infos.value!;
    return {
      winner: winnerId ? (winnerId === leftId ? 0 : 1) : null,
      isSurrender: endReason === GAME_OVER_REASONS.SURRENDER,
      score: null
    };
  });

  // --- what it gave to the player
  const gold = computed<GoldReward | null>(() =>
    isFinished.value ? (myself.value?.goldRewards ?? null) : null
  );
  const isRated = computed(
    () => infos.value?.type === GAME_TYPES.MATCHMAKING && !!myself.value
  );
  const mmr = computed<RatingChange | null>(() => {
    if (!isFinished.value || !isRated.value || !me.value) return null;
    const change = myself.value!.mmr;
    if (change) {
      return {
        before: Math.round(change.before),
        after: Math.round(change.after)
      };
    }
    // a draw is not rated: nothing moves
    if (infos.value!.winnerId) return null;
    const current = Math.round(me.value.mmr);
    return { before: current, after: current };
  });

  return {
    ...run,
    infos,
    error,
    fighters,
    status: gameStatus,
    statusText,
    isBoardOpen,
    result,
    gold,
    mmr
  };
};
