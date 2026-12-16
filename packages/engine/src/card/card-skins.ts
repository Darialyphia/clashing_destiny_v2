import type { Values } from '@game/shared';

/**
 * What the front of a card looks like behind its art and text. Players get the default one and buy the others in the shop,
 * then choose which one each of their decks uses: every card of the deck, and the deck itself, have it.
 *
 * The client draws a skin from the images named after its id in `assets/ui/card/v3/templates`.
 */
export const CARD_SKINS = {
  default: {
    id: 'default',
    name: 'Default'
  },
  'hollow-tree': {
    id: 'hollow-tree',
    name: 'Hollow Tree'
  },
  'crimson-battleground': {
    id: 'crimson-battleground',
    name: 'Crimson Battleground'
  }
} as const satisfies Record<string, { id: string; name: string }>;

export type CardSkin = Values<typeof CARD_SKINS>;
export type CardSkinId = CardSkin['id'];

export const DEFAULT_CARD_SKIN = CARD_SKINS.default;

/** Decks and replays can refer to a skin that no longer exists: it falls back to the default one. */
export const getCardSkin = (id?: string | null): CardSkin =>
  Object.values(CARD_SKINS).find(skin => skin.id === id) ?? DEFAULT_CARD_SKIN;
