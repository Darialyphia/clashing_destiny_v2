import type { GameInfos } from '@game/api';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import type { MinionBlueprint } from '@game/engine/src/card/card-blueprint';
import type { Deck } from '../composables/usePlay';
import { FACTION_LOOKS } from '../faction-looks';
import { minionSprite } from '../minion-sprite';

/** 0 is on the left, 1 on the right */
export type Side = 0 | 1;
export const SIDES = [0, 1] as const;

/** Someone in a game, and the minion that stands for their deck. */
export type Fighter = {
  name: string;
  faction: string;
  accent: string;
  /** its blueprint, then its sprite */
  coverId: string;
  champion: string;
};
export type Fighters = [Fighter, Fighter];

export const deckFighter = (
  name: string,
  deck: Pick<Deck, 'faction' | 'accent' | 'coverId' | 'champion'>
): Fighter => ({
  name,
  faction: deck.faction,
  accent: deck.accent,
  coverId: deck.coverId,
  champion: deck.champion
});

type OnlinePlayer = GameInfos['players'][number];
/** Shown with their faction's minion: one from their deck would tell the other player what is in it. */
export const factionFighter = ({ user }: OnlinePlayer): Fighter => {
  const factionId = user.deck.factionId ?? FACTION_IDS.LYONAR;
  const { accent, championId } = FACTION_LOOKS[factionId];
  return {
    name: user.username,
    faction: factionId.toLowerCase(),
    accent,
    coverId: championId,
    champion: minionSprite(CARDS_DICTIONARY[championId])!
  };
};

export const soundsOf = ({ coverId }: Fighter) =>
  (CARDS_DICTIONARY[coverId] as MinionBlueprint).sounds;
