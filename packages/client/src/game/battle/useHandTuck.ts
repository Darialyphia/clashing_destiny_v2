import type { InjectionKey, Ref } from 'vue';
import { useSafeInject } from '@/shared/composables/useSafeInject';

/** Where there is no room for the hand, it's tucked in the corner until it's opened. */
type HandTuck = { isOpen: Ref<boolean> };
const HAND_TUCK_KEY = Symbol('hand_tuck') as InjectionKey<HandTuck>;

export const provideHandTuck = () => {
  const tuck: HandTuck = { isOpen: ref(false) };
  provide(HAND_TUCK_KEY, tuck);
  return tuck;
};
export const useHandTuck = () => useSafeInject(HAND_TUCK_KEY);
