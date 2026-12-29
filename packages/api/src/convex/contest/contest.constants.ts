import { RARITIES } from '@game/engine/src/card/card.enums';
import type { Values } from '@game/shared';

/** Where a contest is at. It is changed by hand, from the dashboard. */
export const CONTEST_STATES = {
  /** nobody sees it */
  OFF: 'OFF',
  /** players submit their card, and change it as much as they want */
  SUBMITTING: 'SUBMITTING',
  /** the cards don't change anymore, and players vote */
  JUDGING: 'JUDGING',
  /** the best cards are shown, with their votes */
  FINISHED: 'FINISHED'
} as const;
export type ContestState = Values<typeof CONTEST_STATES>;

export const CONTEST_VOTES_PER_PLAYER = 3;
/** how many of the best cards are rewarded */
export const CONTEST_REWARDED_PLACES = 5;

export const CARD_DESIGN_RARITIES = [
  RARITIES.COMMON,
  RARITIES.RARE,
  RARITIES.EPIC,
  RARITIES.LEGENDARY
] as const;

export const CARD_DESIGN_NAME_MAX_LENGTH = 24;
/** of what players read: the tags don't count */
export const CARD_DESIGN_TEXT_MAX_LENGTH = 200;
/** with the tags */
export const CARD_DESIGN_RAW_TEXT_MAX_LENGTH = 1500;
/** only what fits on a card: a silly number is up to the moderators */
export const CARD_DESIGN_STAT_MAX = 99;
