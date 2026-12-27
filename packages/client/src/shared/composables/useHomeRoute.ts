import type { RouteLocationRaw } from 'vue-router';
import { useSessionStorage } from '@vueuse/core';

type HomeName = 'ClientHome' | 'ClientV2Home';
const lastHome = useSessionStorage<HomeName>('client-home', 'ClientHome');

/** Where "home" is while the UI revamp lives next to the current client: the one this tab showed last. */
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
