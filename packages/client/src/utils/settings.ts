import { defaultKeyBindings } from './keybindings';

// bump this when making a breaking change to the settings shape
export const SETTINGS_VERSION = 1;

export const getDefaultSettings = () => ({
  bindings: defaultKeyBindings,
  sound: {
    musicVolume: [50],
    sfxVolume: [50]
  },
  // also read by the API, which keeps friends out of the games of players who turned it off
  privacy: {
    allowFriendsToSpectate: true
  }
});

export type Settings = ReturnType<typeof getDefaultSettings>;
