import { api } from '@game/api';
import type { InjectionKey, Ref } from 'vue';
import {
  getDefaultSettings,
  SETTINGS_VERSION,
  type Settings
} from '@/utils/settings';
import {
  useAuth,
  useAuthedMutation,
  useAuthedQuery
} from '@/auth/composables/useAuth';
import { musicVolume } from '@/music/music-volume';
import { useSafeInject } from './useSafeInject';
import { createDefu } from 'defu';

export type UserSettingsContext = { settings: Ref<Settings>; save: () => void };
export const USER_SETTINGS_INJECTION_KEY = Symbol(
  'user_settings'
) as InjectionKey<UserSettingsContext>;

// on its own, defu adds the default values after the saved ones
const mergeSettings = createDefu((merged, key, value) => {
  if (!Array.isArray(value)) return false;
  merged[key] = value;
  return true;
});

const withDefaults = (saved: object) => {
  const settings = mergeSettings(saved, getDefaultSettings()) as Settings;
  const { sound } = settings;
  // some were saved with several values, and a slider can't move its first one past the next
  sound.musicVolume = sound.musicVolume.slice(0, 1);
  sound.sfxVolume = sound.sfxVolume.slice(0, 1);
  return settings;
};

export const provideUserSettings = () => {
  const { sessionId } = useAuth();

  const settings = ref(getDefaultSettings());
  settings.value.sound.musicVolume = [musicVolume.value];
  const isLoggedIn = computed(() => !!sessionId.value);

  const { data: savedSettings } = useAuthedQuery(api.users.settings, {});
  watchEffect(() => {
    if (savedSettings.value) {
      settings.value = withDefaults(savedSettings.value.settings);
    }
  });

  watch(
    () => settings.value.sound.musicVolume[0],
    volume => {
      musicVolume.value = volume;
    }
  );

  const { mutate: saveSettings } = useAuthedMutation(api.users.saveSettings);

  provide(USER_SETTINGS_INJECTION_KEY, {
    settings,
    save: () => {
      if (!isLoggedIn.value) return;
      saveSettings({ version: SETTINGS_VERSION, settings: settings.value });
    }
  });
};

export const useUserSettings = () => useSafeInject(USER_SETTINGS_INJECTION_KEY);
