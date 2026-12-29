import type { RateLimit } from '../utils/rateLimit';
import { COSMETIC_KINDS, type OwnedCosmetic } from './cosmetic.constants';

/** An emote is called by its id, and the client draws it from the image of that name in `assets/emotes`. */
export type EmoteId =
  | 'ahegao'
  | 'derp'
  | 'ezpepe'
  | 'kaibashock'
  | 'lul'
  | 'poggers'
  | 'yussy';

/** In the order players pick them from. Everybody has the free ones, the others have to be owned, like in the shop. */
export const EMOTES: Readonly<Record<EmoteId, { isFree: boolean }>> = {
  ahegao: { isFree: true },
  derp: { isFree: true },
  ezpepe: { isFree: true },
  kaibashock: { isFree: true },
  lul: { isFree: true },
  poggers: { isFree: true },
  yussy: { isFree: true }
};

export const EMOTE_IDS = Object.keys(EMOTES) as EmoteId[];

/** How often a player can send emotes in a game. */
export const GAME_EMOTE_RATE_LIMIT: RateLimit = { count: 3, windowMs: 10_000 };

/** Whether it exists, and is free or among what the player owns. */
export const canUseEmote = (id: unknown, owned: OwnedCosmetic[]): id is EmoteId => {
  const emoteId = EMOTE_IDS.find(emoteId => emoteId === id);
  if (!emoteId) return false;
  return (
    EMOTES[emoteId].isFree ||
    owned.some(({ kind, itemId }) => kind === COSMETIC_KINDS.EMOTE && itemId === emoteId)
  );
};
