import type { InjectionKey, Ref } from 'vue';

const GAME_INTRO_INJECTION_KEY = Symbol('game-intro') as InjectionKey<
  Readonly<Ref<boolean>>
>;

/**
 * Lets the game know that something (like the versus screen) still covers it,
 * so that what asks for the player's attention waits for it to be gone.
 */
export const provideGameIntro = (isPlaying: Readonly<Ref<boolean>>) => {
  provide(GAME_INTRO_INJECTION_KEY, isPlaying);
};

// games without an intro (sandbox, tutorial...) are never covered
export const useIsGameIntroPlaying = () =>
  inject(GAME_INTRO_INJECTION_KEY, ref(false));
