import { defineTable } from 'convex/server';
import { v } from 'convex/values';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';

// every faction except Neutral
export const DECK_FACTION_VALIDATOR = v.union(
  v.literal(FACTION_IDS.LYONAR),
  v.literal(FACTION_IDS.SONGHAI),
  v.literal(FACTION_IDS.VETRUVIAN),
  v.literal(FACTION_IDS.ABYSSIAN),
  v.literal(FACTION_IDS.MAGMAR),
  v.literal(FACTION_IDS.VANAR)
);

export const deckSchemas = {
  decks: defineTable({
    name: v.string(),
    ownerId: v.id('users'),
    // always set for new decks, optional only until the setDeckFactions migration has run everywhere
    factionId: v.optional(DECK_FACTION_VALIDATOR),
    // the foil effect of every foil card of the deck, the default one if there is none
    foilEffectId: v.optional(v.string()),
    // the blueprint whose sprite is shown on the deck, the minion of its faction if there is none.
    // One the owner has, not always one of the deck: other players can see it
    coverBlueprintId: v.optional(v.string()),
    // the skin of every card of the deck, and of the deck itself, the default one if there is none
    cardSkinId: v.optional(v.string()),
    // the player's side of the board in the games they play with the deck, the default one if there is none
    boardSkinId: v.optional(v.string()),
    cards: v.array(
      v.object({
        cardId: v.id('cards'),
        copies: v.number(),
        // replaces the deck's foil effect for this card
        foilEffectId: v.optional(v.string())
      })
    )
  }).index('by_owner_id', ['ownerId'])
};
