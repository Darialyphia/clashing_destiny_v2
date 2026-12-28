import { useLocalStorage } from '@vueuse/core';
import { useUserSettings } from '@/shared/composables/useUserSettings';
import {
  DEFAULT_SCENE_ID,
  SCENES,
  type Scene,
  type SceneId
} from '../scenes';

/** The one this device showed last: for the login page, and until the settings of the account are there. */
const lastSceneId = useLocalStorage<SceneId>('client-scene', DEFAULT_SCENE_ID);

/** The place behind the menus, chosen by the player and saved with their settings. */
export const useScene = () => {
  const { settings, save } = useUserSettings();

  const sceneId = computed<SceneId>(() => {
    const id = settings.value.appearance.scene ?? lastSceneId.value;
    return id in SCENES ? id : DEFAULT_SCENE_ID;
  });
  watch(
    sceneId,
    id => {
      lastSceneId.value = id;
    },
    { immediate: true }
  );

  return {
    sceneId,
    scene: computed<Scene>(() => SCENES[sceneId.value]),
    selectScene: (id: SceneId) => {
      settings.value.appearance.scene = id;
      save();
    }
  };
};
