import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import type { Nullable } from '@game/shared';
import { FACTION_LOOKS } from '@/client-v2/faction-looks';
import { minionSprite } from '@/client-v2/minion-sprite';

/** The minion shown on the decks of a faction whose player picked none. */
export const getDefaultDeckCover = (factionId: Nullable<string>) =>
  CARDS_DICTIONARY[FACTION_LOOKS[factionId ?? FACTION_IDS.LYONAR].championId];

/**
 * The minion whose sprite is shown on a deck: the one the player picked, or the one of its faction.
 * It never depends on the cards of the deck: shown to another player, it would tell them what is in there.
 */
export const getDeckCover = (deck: {
  factionId: Nullable<string>;
  coverBlueprintId?: Nullable<string>;
}) => {
  const picked = CARDS_DICTIONARY[deck.coverBlueprintId ?? ''];
  return minionSprite(picked) ? picked : getDefaultDeckCover(deck.factionId);
};
