import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { defaultCardArt } from '../../src/card/card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../src/card/card.enums';
import { FACTION_IDS, type FactionId } from '../../src/card/factions/factions';
import type { DeckCard } from './test-session';

/** A vanilla minion with the given resource stats, for tests about mana and factions. */
export const makeTestMinion = ({
  id,
  manaSupply,
  manaCost = 1,
  factionId = FACTION_IDS.NEUTRAL,
  onInit = async () => {}
}: {
  id: string;
  manaSupply: number;
  manaCost?: number;
  factionId?: FactionId;
  onInit?: MinionBlueprint['onInit'];
}): MinionBlueprint => ({
  id,
  name: id,
  description: '',
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/test'),
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost,
  manaSupply,
  level: 1,
  exp: 1,
  factionId,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 1,
  commandment: 0,
  canPlay: () => true,
  abilities: [],
  onInit,
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
});

export const deckOf = (blueprintId: string, count: number): DeckCard[] =>
  Array.from({ length: count }, () => ({ blueprintId, isFoil: false }));
