import { useLocalStorage } from '@vueuse/core';
import { getDefaultSettings } from '@/utils/settings';

/**
 * The music volume of the user settings, from 0 to 100, as this device last knew it: players who turned the music
 * off would hear it on every page until their settings are loaded otherwise.
 */
export const musicVolume = useLocalStorage(
  'music-volume',
  getDefaultSettings().sound.musicVolume[0]
);
