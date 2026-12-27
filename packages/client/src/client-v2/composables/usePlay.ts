import type { InjectionKey } from 'vue';
import { useLocalStorage } from '@vueuse/core';
import { api, type DeckId } from '@game/api';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { isDefined } from '@game/shared';
import { useAuthedMutation, useAuthedQuery } from '@/auth/composables/useAuth';
import { useMe } from '@/auth/composables/useMe';
import { useDecks, type UserDeck } from '@/card/composables/useDecks';
import { getDeckCover } from '@/card/deck-cover';
import { useLeaveMatchmaking } from '@/matchmaking/composables';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import { FACTION_LOOKS } from '../faction-looks';
import { minionSprite } from '../minion-sprite';
import { MODES, type ModeId } from '../play-modes';

/** A deck of the player, with what it takes to show it. */
export type Deck = {
  id: DeckId;
  name: string;
  /** in lower case, like its images */
  faction: string;
  accent: string;
  /** the minion standing for it: its blueprint, then its sprite */
  coverId: string;
  champion: string;
  skinId: string | null;
  /** what keeps it from being played */
  problem: string | null;
  source: UserDeck;
};

/** What the Play button does on a page that prepares a game. */
export type PlayAction = {
  label: string;
  /** returns true when it started something worth celebrating */
  run: () => boolean | void;
  isDisabled?: boolean;
  /** the deck next to the button matters here */
  hasDeck?: boolean;
  /** goes back rather than forward */
  isQuiet?: boolean;
  /** what the player waits for */
  waiting?: { label: string; progress: string };
};

/** How a deck shows up: also while it is being edited. */
export const describeDeck = (
  deck: Pick<
    UserDeck,
    'name' | 'factionId' | 'coverBlueprintId' | 'cardSkinId'
  > & { cards: { blueprintId: string }[] }
) => {
  const { accent, championId } =
    FACTION_LOOKS[deck.factionId ?? FACTION_IDS.LYONAR];
  const cover = getDeckCover(
    deck.cards
      .map(card => CARDS_DICTIONARY[card.blueprintId])
      .filter(isDefined)
      .map(blueprint => ({ blueprint })),
    deck.coverBlueprintId ?? null
  )?.blueprint;
  const card = minionSprite(cover) ? cover! : CARDS_DICTIONARY[championId];
  return {
    name: deck.name || 'Unnamed deck',
    faction: (deck.factionId ?? FACTION_IDS.NEUTRAL).toLowerCase(),
    accent,
    coverId: card.id,
    champion: minionSprite(card)!,
    skinId: deck.cardSkinId ?? null
  };
};
const toDeck = (deck: UserDeck): Deck => ({
  ...describeDeck(deck),
  id: deck.id,
  problem:
    deck.isValid.result === 'failure'
      ? (deck.isValid.violations[0]?.reason ?? 'This deck is not finished.')
      : null,
  source: deck
});

/** What Play starts, and with which deck: remembered on this device. */
const createPlay = () => {
  const { data: me } = useMe();
  const { data: userDecks, isLoading: areDecksLoading } = useDecks();
  const { add: addToast } = useToast();

  // --- the deck
  const decks = computed<Deck[]>(() => (userDecks.value ?? []).map(toDeck));
  const deckId = useLocalStorage('play-deck', '');
  const deck = computed<Deck | null>(
    () =>
      decks.value.find(({ id }) => id === deckId.value) ??
      decks.value.find(({ problem }) => !problem) ??
      decks.value[0] ??
      null
  );
  const deckIndex = computed(() =>
    decks.value.findIndex(({ id }) => id === deck.value?.id)
  );
  const chooseDeck = (id: string) => {
    deckId.value = id;
  };
  const stepDeck = (offset: number) => {
    const { length } = decks.value;
    if (!length) return;
    chooseDeck(decks.value[(deckIndex.value + offset + length) % length].id);
  };

  // --- the mode
  const modeId = useLocalStorage<ModeId>('play-mode', 'matchmaking');
  const mode = computed(
    () => MODES.find(({ id }) => id === modeId.value) ?? MODES[0]
  );
  const route = useRoute();
  const lobby = computed(() => me.value?.currentLobby);
  /** the mode as it is shown: a friend's challenge leads to a lobby, whatever Play starts */
  const look = computed(() =>
    lobby.value || route.name === 'ClientV2Lobbies'
      ? MODES.find(({ id }) => id === 'lobby')!
      : mode.value
  );

  // --- the queue
  const queue = computed(() => me.value?.currentJoinedMatchmaking);
  const { data: queues } = useAuthedQuery(api.matchmaking.list, {});
  const { mutate: join, isLoading: isJoining } = useAuthedMutation(
    api.matchmaking.join,
    {
      onError(error) {
        addToast({
          title: 'Could not join matchmaking',
          description: getErrorMessage(error),
          variant: 'error'
        });
      }
    }
  );
  const { mutate: leaveQueue, isLoading: isLeavingQueue } =
    useLeaveMatchmaking();
  /** returns false when the deck can't be played */
  const joinQueue = () => {
    const name = queues.value?.[0]?.name;
    if (!deck.value || !name) return false;
    if (deck.value.problem) {
      addToast({
        title: `${deck.value.name} can’t be played`,
        description: deck.value.problem,
        variant: 'error'
      });
      return false;
    }
    void join({ name, deckId: deck.value.id });
    return true;
  };
  const isQueueKnown = computed(() => !!queues.value?.length);

  // --- the pages that prepare a game take the button over
  const action = shallowRef<PlayAction | null>(null);

  return {
    decks,
    areDecksLoading,
    deck,
    deckIndex,
    chooseDeck,
    stepDeck,
    modeId,
    mode,
    look,
    queue,
    lobby,
    isQueueKnown,
    joinQueue,
    leaveQueue: () => leaveQueue({}),
    isQueueBusy: computed(() => isJoining.value || isLeavingQueue.value),
    action
  };
};

export type Play = ReturnType<typeof createPlay>;
const PLAY_KEY = Symbol('client_v2_play') as InjectionKey<Play>;

export const providePlay = () => {
  const play = createPlay();
  provide(PLAY_KEY, play);
  return play;
};
export const usePlay = () => useSafeInject(PLAY_KEY);

/** Makes the Play button do what comes next on this page, for as long as it is shown. */
export const usePlayAction = (getAction: () => PlayAction | null) => {
  const { action } = usePlay();
  watchEffect(() => {
    action.value = getAction();
  });
  // before the next page comes in, and sets its own
  onBeforeUnmount(() => {
    action.value = null;
  });
};
