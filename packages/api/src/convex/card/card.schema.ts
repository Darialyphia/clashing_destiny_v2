import { defineTable } from 'convex/server';
import { v } from 'convex/values';
import { BOOSTER_PACK_STATUS, BOOSTER_PACKS_CATALOG } from './card.constants';
import { RARITIES } from '@game/engine/src/card/card.enums';

export const CARD_SET_VALIDATOR = v.union(
  v.literal(BOOSTER_PACKS_CATALOG.CORE_STANDARD.id)
);
export const BOOSTER_STATUS_VALIDATOR = v.union(
  v.literal(BOOSTER_PACK_STATUS.PENDING),
  v.literal(BOOSTER_PACK_STATUS.OPENED)
);

const REROLLABLE_RARITY_VALIDATOR = v.union(
  v.literal(RARITIES.COMMON),
  v.literal(RARITIES.RARE),
  v.literal(RARITIES.EPIC),
  v.literal(RARITIES.LEGENDARY)
);

const REROLLED_CARD_VALIDATOR = v.object({
  blueprintId: v.string(),
  isFoil: v.boolean(),
  rarity: REROLLABLE_RARITY_VALIDATOR
});

export const cardSchemas = {
  // one row per foil effect a player owns, the default one excepted as everybody has it
  ownedFoilEffects: defineTable({
    ownerId: v.id('users'),
    // not a union of the known ids: an effect can be withdrawn while players still own it
    effectId: v.string()
  }).index('by_owner_id', ['ownerId']),

  cards: defineTable({
    blueprintId: v.string(),
    ownerId: v.id('users'),
    copiesOwned: v.number(),
    isFoil: v.boolean()
  })
    .index('by_blueprint_id', ['blueprintId'])
    .index('by_owner_id', ['ownerId'])
    .index('by_owner_id_blueprint_id', ['ownerId', 'blueprintId', 'isFoil']),

  boosterPacks: defineTable({
    ownerId: v.id('users'),
    packType: CARD_SET_VALIDATOR,
    status: BOOSTER_STATUS_VALIDATOR,
    acquiredAt: v.number(),
    openedAt: v.optional(v.number()),
    content: v.array(
      v.object({
        blueprintId: v.string(),
        isFoil: v.boolean()
      })
    ),
    reroll: v.optional(
      v.object({
        slot: v.number(),
        from: REROLLED_CARD_VALIDATOR,
        to: REROLLED_CARD_VALIDATOR,
        rerolledAt: v.number()
      })
    )
  })
    .index('by_owner_id', ['ownerId'])
    .index('by_owner_id_status', ['ownerId', 'status'])
};
