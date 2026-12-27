import { useSessionStorage } from '@vueuse/core';

type HomeName = 'ClientHome' | 'ClientV2Home';
const lastHome = useSessionStorage<HomeName>('client-home', 'ClientHome');

/** Where "home" is while the UI revamp lives next to the current client: the one this tab showed last. */
export const useHomeRoute = () => computed(() => ({ name: lastHome.value }));

export const rememberHome = (name: HomeName) => {
  lastHome.value = name;
};
