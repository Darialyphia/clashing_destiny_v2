import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router';
import { useLocalStorage } from '@vueuse/core';

type HomeName = 'ClientHome' | 'ClientV2Home';
/** The old UI (ClientHome) is still there for who prefers it: this is the one this device showed last. */
const lastHome = useLocalStorage<HomeName>('client-home', 'ClientV2Home');

/** Where "home" is: the one this device showed last. */
export const useHomeRoute = () => computed(() => ({ name: lastHome.value }));

/** Where a lobby is shown: next to that home. */
export const lobbyRoute = (id: string): RouteLocationRaw =>
  lastHome.value === 'ClientV2Home'
    ? { name: 'ClientV2Lobbies', query: { lobby: id } }
    : { name: 'Lobby', params: { id } };

/** Where the player's game is played: next to that home. */
export const currentGameRoute = (): RouteLocationRaw => ({
  name: lastHome.value === 'ClientV2Home' ? 'ClientV2Game' : 'CurrentGame'
});

export const rememberHome = (name: HomeName) => {
  lastHome.value = name;
};

/** Navigation guard: the addresses that are the same for everyone lead to the UI of this device. */
export const redirectToChosenUi = (
  to: RouteLocationNormalized
): RouteLocationRaw | undefined => {
  // /client, where the game always was
  if (to.name === 'ClientHome' && lastHome.value !== 'ClientHome') {
    return { name: lastHome.value };
  }
  // back from the payment page
  const isBackFromPayment = to.name === 'ClientV2Shop' && to.query.checkout;
  if (isBackFromPayment && lastHome.value === 'ClientHome') {
    return { name: 'Shop', query: to.query };
  }
};
