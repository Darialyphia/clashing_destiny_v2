import type {
  ArtifactBlueprint,
  MinionBlueprint,
  SecretBlueprint
} from '../../src/card/card-blueprint';
import { defaultCardArt } from '../../src/card/card-utils';
import {
  CARD_EVENTS,
  CARD_KINDS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../src/card/card.enums';
import { FACTION_IDS, type FactionId } from '../../src/card/factions/factions';
import type { DeckCard } from './test-session';

/** A vanilla minion with the given resource stats, for tests about mana and factions. */
export const makeTestMinion = ({
  id,
  manaSupply,
  manaCost = 1,
  factionId = FACTION_IDS.NEUTRAL,
  maxHp = 1,
  atk = 1,
  onInit = async () => {}
}: {
  id: string;
  manaSupply: number;
  manaCost?: number;
  factionId?: FactionId;
  maxHp?: number;
  atk?: number;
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
  atk,
  maxHp,
  commandment: 0,
  canPlay: () => true,
  abilities: [],
  onInit,
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldScore: () => 1,
    shouldMove: () => 1,
    getAbilityThreat: () => 0,
    shouldSummonAt: () => 0,
    getPlayTiming: () => 0
  }
});

export const deckOf = (blueprintId: string, count: number): DeckCard[] =>
  Array.from({ length: count }, () => ({ blueprintId, isFoil: false }));

const testCardBase = (id: string) => ({
  id,
  name: id,
  description: '',
  collectable: false,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: []
});

/** A Secret that never triggers. */
export const makeTestSecret = (
  id: string
): SecretBlueprint<typeof CARD_EVENTS.CARD_AFTER_DESTROY> => ({
  ...testCardBase(id),
  art: defaultCardArt('secrets/test'),
  kind: CARD_KINDS.SECRET,
  canPlay: () => true,
  async onInit() {},
  async onTrigger() {},
  async getTargets() {
    return { cancelled: false, result: { cards: [], spaces: [], effect: null } };
  },
  trigger: { eventName: CARD_EVENTS.CARD_AFTER_DESTROY, filter: () => false },
  aiHints: { shouldPlay: () => 1, shouldPlaceAt: () => 1 }
});

/** An Artifact with no effect. */
export const makeTestArtifact = (id: string): ArtifactBlueprint => ({
  ...testCardBase(id),
  art: defaultCardArt('artifacts/test'),
  kind: CARD_KINDS.ARTIFACT,
  durability: 2,
  abilities: [],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: { shouldPlay: () => 1 }
});
