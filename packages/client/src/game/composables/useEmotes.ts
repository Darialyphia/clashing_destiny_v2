import { useSessionStorage } from '@vueuse/core';
import type { InjectionKey } from 'vue';
import {
  GAME_EMOTE_RATE_LIMIT,
  isOverRateLimit,
  type EmoteId,
  type GameId
} from '@game/api';
import { useMe } from '@/auth/composables/useMe';
import { useBlockedPlayers } from '@/friend/composables/useFriends';
import { useUserSettings } from '@/shared/composables/useUserSettings';

const SHOWN_FOR_MS = 3_000;
/** The server measures the time between two emotes when it gets them, which is never exactly what it was here. */
const LATENCY_MARGIN_MS = 500;

export type SentEmote = { playerId: string; emoteId: EmoteId };
type ShownEmote = { key: number; id: EmoteId };

type EmoteOptions = {
  gameId: GameId;
  subscribe: (cb: (emote: SentEmote) => void) => void;
  /** not for someone who only watches */
  send?: (emoteId: EmoteId) => void;
};

const makeEmotes = ({ gameId, subscribe, send }: EmoteOptions) => {
  const { data: me } = useMe();
  const { settings } = useUserSettings();
  const { data: blockedPlayers } = useBlockedPlayers();

  // --- what the players say
  const shown = shallowReactive(new Map<string, ShownEmote>());
  let count = 0;
  const timeouts = new Set<ReturnType<typeof setTimeout>>();
  const wait = (run: () => void, delay: number) => {
    const timeout = setTimeout(() => {
      timeouts.delete(timeout);
      run();
    }, delay);
    timeouts.add(timeout);
  };
  onScopeDispose(() => timeouts.forEach(clearTimeout));

  // the player's own ones come back from the server too: they are only shown once the others get them
  subscribe(({ playerId, emoteId }) => {
    const emote = { key: ++count, id: emoteId };
    shown.set(playerId, emote);
    wait(() => {
      if (shown.get(playerId) === emote) shown.delete(playerId);
    }, SHOWN_FOR_MS);
  });

  // kept when the page is reloaded, but only for that game
  const mutedGameId = useSessionStorage('muted-emotes-game', '');
  const isMuted = computed({
    get: () => mutedGameId.value === gameId,
    set: value => {
      mutedGameId.value = value ? gameId : '';
    }
  });
  const areOthersShown = computed(() => settings.value.gameplay.showEmotes);
  const isHidden = (playerId: string) =>
    playerId !== me.value?.id &&
    (!areOthersShown.value ||
      isMuted.value ||
      !!blockedPlayers.value?.some(({ id }) => id === playerId));

  // --- what the player says
  let sentAt: number[] = [];
  const isWaiting = ref(false);

  return {
    emoteOf: (playerId: string) =>
      isHidden(playerId) ? null : (shown.get(playerId) ?? null),
    isMuted,
    areOthersShown,
    /** the player has sent too many of them: the server would refuse the next one */
    isWaiting: readonly(isWaiting),
    send:
      send &&
      ((emoteId: EmoteId) => {
        if (isWaiting.value) return;
        send(emoteId);
        const now = Date.now();
        const { count, windowMs } = GAME_EMOTE_RATE_LIMIT;
        sentAt = [...sentAt, now].slice(-count);
        if (!isOverRateLimit(sentAt, now, GAME_EMOTE_RATE_LIMIT)) return;
        isWaiting.value = true;
        wait(
          () => {
            isWaiting.value = false;
          },
          sentAt[0] + windowMs - now + LATENCY_MARGIN_MS
        );
      })
  };
};

export type Emotes = ReturnType<typeof makeEmotes>;
const EMOTES_KEY = Symbol('emotes') as InjectionKey<Emotes>;

export const provideEmotes = (options: EmoteOptions) =>
  provide(EMOTES_KEY, makeEmotes(options));
/** Null when there is nobody to send them to, or to get them from: against the AI, in a replay... */
export const useEmotes = () => inject(EMOTES_KEY, null);
