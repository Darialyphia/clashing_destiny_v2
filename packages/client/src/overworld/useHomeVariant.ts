import { useLocalStorage } from '@vueuse/core';

export type HomeVariant = 'classic' | 'overworld';

/** Which version of the home page this device shows. The overworld is experimental, so it is opt-in. */
export const useHomeVariant = () =>
  useLocalStorage<HomeVariant>('home-variant', 'classic');
