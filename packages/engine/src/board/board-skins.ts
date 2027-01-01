import type { Values } from '@game/shared';

/**
 * What a player's side of the board looks like. Players buy them in the shop, then choose which one each of their decks
 * uses: both players see it, each on the side of its owner.
 *
 * The client draws a board from the image named after its id in `assets/boards`.
 */
export const BOARD_SKINS = {
  bastion: {
    id: 'bastion',
    name: 'Lyonar Bastion'
  },
  temple: {
    id: 'temple',
    name: 'Songhai Temple'
  },
  ruins: {
    id: 'ruins',
    name: 'Vetruvian Ruins'
  },
  wastes: {
    id: 'wastes',
    name: 'Abyssian Wastes'
  },
  hatchery: {
    id: 'hatchery',
    name: 'Magmar Hatchery'
  },
  icefield: {
    id: 'icefield',
    name: 'Vanar Icefield'
  }
} as const satisfies Record<string, { id: string; name: string }>;

export type BoardSkin = Values<typeof BOARD_SKINS>;
export type BoardSkinId = BoardSkin['id'];

/**
 * Null for the default board, that depends on the side it is on.
 * Decks and replays can refer to a skin that no longer exists: it falls back to the default board too.
 */
export const getBoardSkin = (id?: string | null): BoardSkin | null =>
  Object.values(BOARD_SKINS).find(skin => skin.id === id) ?? null;
