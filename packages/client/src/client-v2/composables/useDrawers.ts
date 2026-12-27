import type { InjectionKey } from 'vue';
import { onKeyStroke } from '@vueuse/core';
import type { UserId } from '@game/api';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { useStage } from './useStage';

/** The panels that open under the icons of the top bar, one at a time. */
export type Drawer = 'friends' | 'settings' | 'install';

const createDrawers = ({
  playSound
}: Pick<ReturnType<typeof useStage>, 'playSound'>) => {
  const drawer = ref<Drawer | null>(null);
  /** the friend whose messages are shown next to the list */
  const chatId = ref<UserId | null>(null);

  const close = () => {
    drawer.value = null;
  };
  const toggle = (name: Drawer) => {
    drawer.value = drawer.value === name ? null : name;
    playSound(
      drawer.value ? 'sfx_ui_panel_swoosh_enter' : 'sfx_ui_panel_swoosh_exit'
    );
  };
  const openChat = (id: UserId) => {
    drawer.value = 'friends';
    chatId.value = id;
  };

  watch(drawer, () => {
    if (drawer.value !== 'friends') chatId.value = null;
  });
  const route = useRoute();
  watch(() => route.path, close);
  onKeyStroke('Escape', () => {
    if (chatId.value) chatId.value = null;
    else close();
  });

  return { drawer, chatId, close, toggle, openChat };
};

type Drawers = ReturnType<typeof createDrawers>;
const DRAWERS_KEY = Symbol('client_v2_drawers') as InjectionKey<Drawers>;

/** Takes the stage: the component that provides it can't inject it. */
export const provideDrawers = (stage: Parameters<typeof createDrawers>[0]) => {
  const drawers = createDrawers(stage);
  provide(DRAWERS_KEY, drawers);
  return drawers;
};
export const useDrawers = () => useSafeInject(DRAWERS_KEY);
