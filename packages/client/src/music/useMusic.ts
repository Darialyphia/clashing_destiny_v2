import type { MaybeRefOrGetter, Ref } from 'vue';
import { useDocumentVisibility, useEventListener } from '@vueuse/core';
import { MusicPlayer } from './MusicPlayer';
import { musicVolume } from './music-volume';
import type { TrackId } from './tracks';

export type Music = {
  /** null for silence */
  track: TrackId | null;
  /** from 0 to 1, for the screens with a lot of sounds of their own */
  level?: number;
};

/** The music at full volume, next to the sound effects. */
const SCALE_FACTOR = 0.4;
/** how long the music waits for the next page to ask for some before it stops */
const PAGE_CHANGE_MS = 1000;
const UNLOCKING_EVENTS = [
  'pointerdown',
  'pointerup',
  'touchend',
  'click',
  'keydown'
] as const;

/** What the screens that are there ask for: the last one to come is the one that is heard. */
const requests = shallowRef<{ music: Ref<Music | null> }[]>([]);

/** Out of the pages: the music goes on from one to the next. */
const startMusic = () => {
  const player = shallowRef<MusicPlayer | null>(null);
  const request = computed(
    () => requests.value.findLast(({ music }) => music.value)?.music.value
  );
  const visibility = useDocumentVisibility();
  const isPaused = computed(
    () => visibility.value === 'hidden' || musicVolume.value <= 0
  );

  const music = shallowRef<Music>({ track: null });
  let timer: ReturnType<typeof setTimeout> | undefined;
  watch(
    request,
    value => {
      clearTimeout(timer);
      if (value) {
        music.value = value;
        return;
      }
      timer = setTimeout(() => {
        music.value = { track: null };
      }, PAGE_CHANGE_MS);
    },
    { immediate: true }
  );

  // nothing is loaded for those who turned the music off
  watchEffect(() => {
    if (!isPaused.value && music.value.track)
      player.value ??= new MusicPlayer();
  });
  watchEffect(() => {
    // the ear hears small changes better when it is quiet
    const volume = (musicVolume.value / 100) ** 2;
    player.value?.setVolume(volume * SCALE_FACTOR * (music.value.level ?? 1));
  });
  watchEffect(() => {
    player.value?.setPaused(isPaused.value);
    player.value?.setTrack(music.value.track);
  });

  const stopListening = useEventListener(
    window,
    [...UNLOCKING_EVENTS],
    async () => {
      if (!player.value) return;
      await player.value.unlock();
      stopListening();
    },
    { capture: true, passive: true }
  );
};

let isStarted = false;

/** The music of a screen, for as long as it is there. Nothing changes while it is null. */
export const useMusic = (music: MaybeRefOrGetter<Music | null>) => {
  if (!isStarted) {
    isStarted = true;
    effectScope(true).run(startMusic);
  }

  const request = { music: computed(() => toValue(music)) };
  requests.value = [...requests.value, request];
  onScopeDispose(() => {
    requests.value = requests.value.filter(other => other !== request);
  });
};
