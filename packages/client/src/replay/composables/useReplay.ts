import { useAuthedQuery } from '@/auth/composables/useAuth';
import { api, type GameId } from '@game/api';
import { isReplayCompatible, type GameReplay } from '@game/engine/src/game/replay';

export type ReplayLoadingState =
  | { status: 'loading' }
  // the game has no replay, or doesn't exist
  | { status: 'missing' }
  // recorded by an engine this client can't play back
  | { status: 'incompatible'; engineVersion: string }
  | { status: 'error' }
  | { status: 'ready'; replay: GameReplay };

/**
 * Loads the replay of a game. Replays are public: no account is needed.
 */
export const useReplay = (gameId: Ref<GameId>) => {
  const { data: infos, error, isLoading } = useAuthedQuery(
    api.games.replay,
    computed(() => ({ gameId: gameId.value }))
  );

  const replay = shallowRef<GameReplay | null>(null);
  const hasDownloadFailed = ref(false);

  watch(
    infos,
    async (newInfos, _, onCleanup) => {
      replay.value = null;
      hasDownloadFailed.value = false;
      // checked before downloading, as replay files can be big
      if (!newInfos || !isReplayCompatible(newInfos.engineVersion)) return;

      let isCancelled = false;
      onCleanup(() => {
        isCancelled = true;
      });
      try {
        const response = await fetch(newInfos.url);
        if (!response.ok) throw new Error(`Download failed with status ${response.status}`);
        const downloaded = (await response.json()) as GameReplay;
        if (!isCancelled) replay.value = downloaded;
      } catch (err) {
        console.error('[REPLAY] Failed to download replay', err);
        if (!isCancelled) hasDownloadFailed.value = true;
      }
    },
    { immediate: true }
  );

  return computed<ReplayLoadingState>(() => {
    if (error.value || hasDownloadFailed.value) return { status: 'error' };
    if (isLoading.value || infos.value === undefined) return { status: 'loading' };
    if (!infos.value) return { status: 'missing' };
    if (!isReplayCompatible(infos.value.engineVersion)) {
      return { status: 'incompatible', engineVersion: infos.value.engineVersion };
    }
    if (!replay.value) return { status: 'loading' };
    return { status: 'ready', replay: replay.value };
  });
};
