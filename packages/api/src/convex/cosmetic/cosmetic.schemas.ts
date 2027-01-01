import { defineTable } from 'convex/server';
import { v } from 'convex/values';
import { COSMETIC_KINDS } from './cosmetic.constants';

export const COSMETIC_KIND_VALIDATOR = v.union(
  v.literal(COSMETIC_KINDS.FOIL_EFFECT),
  v.literal(COSMETIC_KINDS.CARD_SKIN),
  v.literal(COSMETIC_KINDS.BOARD_SKIN),
  v.literal(COSMETIC_KINDS.EMOTE)
);

export const cosmeticSchemas = {
  // One row per cosmetic a player owns. Those that everybody has, like the default foil effect, are not stored.
  // Which ones a player uses is stored where they are used, like in their decks for the foil effects, card skins and boards.
  ownedCosmetics: defineTable({
    ownerId: v.id('users'),
    kind: COSMETIC_KIND_VALIDATOR,
    // not a union of the known ids: an item can be withdrawn while players still own it
    itemId: v.string()
  }).index('by_owner_id_kind_item_id', ['ownerId', 'kind', 'itemId'])
};
