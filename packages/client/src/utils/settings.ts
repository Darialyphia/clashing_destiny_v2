import { defaultKeyBindings } from './keybindings';

// bump this when making a breaking change to the settings shape
export const SETTINGS_VERSION = 1;

export const getDefaultSettings = () => ({
  bindings: defaultKeyBindings,
  sound: {
    musicVolume: [50],
    sfxVolume: [50]
  },
  gameplay: {
    // passes for you when you have the initiative but nothing you could do with it
    autoPass: false,
    // notifies you when you get the initiative while the game's tab is in the background
    initiativeNotification: false
  },
  // also read by the API, which keeps friends out of the games of players who turned it off
  privacy: {
    allowFriendsToSpectate: true
  }
});

export type Settings = ReturnType<typeof getDefaultSettings>;
