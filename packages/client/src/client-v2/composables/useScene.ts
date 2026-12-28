import { useDebounceFn, useLocalStorage } from '@vueuse/core';
import { useUserSettings } from '@/shared/composables/useUserSettings';
import {
  DEFAULT_SCENE_ID,
  SCENE_IDS,
  SCENES,
  type Scene,
  type SceneId
} from '../scenes';

/** The one this device showed last: for the login page, and until the settings of the account are there. */
const lastSceneId = useLocalStorage<SceneId>('client-scene', DEFAULT_SCENE_ID);

/** Until it is saved: the settings that come back from the server meanwhile can't undo it. */
const pickedId = ref<SceneId | null>(null);
const SAVE_DELAY_MS = 500;

/** The place behind the menus, chosen by the player and saved with their settings. */
export const useScene = () => {
  const { settings, save } = useUserSettings();

  const sceneId = computed<SceneId>(() => {
    const id =
      pickedId.value ?? settings.value.appearance.scene ?? lastSceneId.value;
    return id in SCENES ? id : DEFAULT_SCENE_ID;
  });
  watch(
    sceneId,
    id => {
      lastSceneId.value = id;
    },
    { immediate: true }
  );

  // once for a player who goes through all the scenes
  const savePicked = useDebounceFn(() => {
    settings.value.appearance.scene = pickedId.value;
    pickedId.value = null;
    save();
  }, SAVE_DELAY_MS);

  /** The scene that many places further, back to the first one after the last */
  const neighbor = (offset: number) => {
    const { length } = SCENE_IDS;
    const index = SCENE_IDS.indexOf(sceneId.value) + offset;
    return SCENE_IDS[(index + length) % length];
  };

  return {
    sceneId,
    scene: computed<Scene>(() => SCENES[sceneId.value]),
    neighbor,
    stepScene: (offset: number) => {
      pickedId.value = neighbor(offset);
      savePicked();
    }
  };
};

/** Resolves when all the images of a scene can be shown at once. */
export const loadScene = (id: SceneId) => {
  const { behindChampion, inFrontOfChampion } = SCENES[id];
  return Promise.allSettled(
    [...behindChampion, ...inFrontOfChampion].map(layer => {
      const image = new Image();
      image.src = layer.image;
      return image.decode();
    })
  );
};
