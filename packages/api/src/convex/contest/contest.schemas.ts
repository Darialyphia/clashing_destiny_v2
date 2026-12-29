import { defineTable } from 'convex/server';
import { v, type Infer } from 'convex/values';
import { RARITIES } from '@game/engine/src/card/card.enums';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import { CONTEST_STATES } from './contest.constants';

/** A minion made by a player: what the game needs to show it, not to play it. */
export const CARD_DESIGN_VALIDATOR = v.object({
  name: v.string(),
  description: v.string(),
  factionId: v.union(
    v.literal(FACTION_IDS.LYONAR),
    v.literal(FACTION_IDS.SONGHAI),
    v.literal(FACTION_IDS.VETRUVIAN),
    v.literal(FACTION_IDS.ABYSSIAN),
    v.literal(FACTION_IDS.MAGMAR),
    v.literal(FACTION_IDS.VANAR),
    v.literal(FACTION_IDS.NEUTRAL)
  ),
  rarity: v.union(
    v.literal(RARITIES.COMMON),
    v.literal(RARITIES.RARE),
    v.literal(RARITIES.EPIC),
    v.literal(RARITIES.LEGENDARY)
  ),
  // like the sprite of a blueprint: "minions/<name>"
  spriteId: v.string(),
  manaCost: v.number(),
  manaSupply: v.number(),
  commandment: v.number(),
  atk: v.number(),
  maxHp: v.number()
});
export type CardDesign = Infer<typeof CARD_DESIGN_VALIDATOR>;

export const contestSchemas = {
  // Added and edited by hand from the dashboard. Players see the most recent one that isn't OFF, so the next contest
  // can be prepared while the results of the last one are still shown.
  contests: defineTable({
    name: v.string(),
    state: v.union(
      v.literal(CONTEST_STATES.OFF),
      v.literal(CONTEST_STATES.SUBMITTING),
      v.literal(CONTEST_STATES.JUDGING),
      v.literal(CONTEST_STATES.FINISHED)
    ),
    // what each place wins, the first place first. Players read that they will be announced until it is there
    rewards: v.optional(v.array(v.string()))
  }),

  // one per player and contest
  contestSubmissions: defineTable({
    contestId: v.id('contests'),
    authorId: v.id('users'),
    card: CARD_DESIGN_VALIDATOR,
    // set by hand from the dashboard, for a card that players shouldn't see
    isHidden: v.boolean(),
    // set by hand from the dashboard to give the card this place whatever its votes, like to break a tie: 1 is the first
    place: v.optional(v.number())
  })
    .index('by_contest_id', ['contestId'])
    .index('by_author_id_contest_id', ['authorId', 'contestId']),

  contestVotes: defineTable({
    contestId: v.id('contests'),
    voterId: v.id('users'),
    submissionId: v.id('contestSubmissions')
  })
    .index('by_contest_id', ['contestId'])
    .index('by_voter_id_contest_id', ['voterId', 'contestId'])
};
