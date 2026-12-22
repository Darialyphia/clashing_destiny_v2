import type { InjectionKey, Ref } from 'vue';

const GAME_COVER_INJECTION_KEY = Symbol('game-cover') as InjectionKey<
  Readonly<Ref<boolean>>
>;

/**
 * Lets the game know that something (like the versus screen, or a failed tutorial step) covers it,
 * so that what asks for the player's attention, like the choice modals, stays hidden until it is gone.
 */
export const provideGameCover = (isCovered: Readonly<Ref<boolean>>) => {
  provide(GAME_COVER_INJECTION_KEY, isCovered);
};

// games that provide nothing (like the sandbox) are never covered
export const useIsGameCovered = () =>
  inject(GAME_COVER_INJECTION_KEY, ref(false));
