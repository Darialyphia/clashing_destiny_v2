import { defineTable } from 'convex/server';
import { v, type Infer } from 'convex/values';

const nullableNumber = v.union(v.number(), v.null());

/**
 * The CardSnapshot of the engine. Enums are plain strings: a card kind, rarity or faction can be removed from the game
 * while snapshots still refer to it.
 *
 * A new field has to be optional, as the snapshots already stored don't have it.
 */
export const CARD_SNAPSHOT_VALIDATOR = v.object({
  name: v.string(),
  description: v.string(),
  kind: v.string(),
  rarity: v.string(),
  factionId: v.union(v.string(), v.null()),
  manaCost: nullableNumber,
  manaSupply: nullableNumber,
  atk: nullableNumber,
  maxHp: nullableNumber,
  commandment: nullableNumber,
  durability: nullableNumber,
  abilities: v.array(
    v.object({
      id: v.string(),
      manaCost: v.number(),
      description: v.string(),
      shouldExhaust: v.boolean()
    })
  )
});
export type StoredCardSnapshot = Infer<typeof CARD_SNAPSHOT_VALIDATOR>;

export const balanceSchemas = {
  // one row per card: its version as of the last deploy, that the next one is compared to
  cardSnapshots: defineTable({
    cardId: v.string(),
    // midnight UTC of the day the card was first seen
    addedOn: v.number(),
    snapshot: CARD_SNAPSHOT_VALIDATOR
  })
    .index('by_card_id', ['cardId'])
    .index('by_added_on', ['addedOn']),

  // one row per card and day, however many times the card changed that day
  cardChanges: defineTable({
    cardId: v.string(),
    // midnight UTC
    day: v.number(),
    // null for a card that was added that day
    before: v.union(CARD_SNAPSHOT_VALIDATOR, v.null()),
    after: CARD_SNAPSHOT_VALIDATOR,
    // set by hand from the dashboard, for a change that isn't worth showing to players, like a typo
    isHidden: v.boolean()
  }).index('by_day_card_id', ['day', 'cardId'])
};
