import type {
  CardArt,
  MinionSounds
} from '@game/engine/src/card/card-blueprint';
import type { CardKind, Rarity } from '@game/engine/src/card/card.enums';
import type { FactionId } from '@game/engine/src/card/factions/factions';
import type { MoodId } from './looks';
import type { BoardCardKeywords as UnitKeywords } from '../components/BoardCard/useBoardCardKeywords';

/**
 * A game as the screen draws it, made from the state of the real one in live/.
 * Everything in it is plain data, and a place of the board is known by the id of its space.
 */

/** What is printed on a card, with the numbers it has now. Its art is made of asset keys. */
export type CardFace = {
  name: string;
  description: string;
  abilities: string[];
  kind: CardKind;
  rarity: Rarity;
  faction: FactionId | null;
  art: CardArt;
  isFoil: boolean;
  skinId?: string;
  sounds: MinionSounds;
  manaCost: number | null;
  baseManaCost: number | null;
  manaSupply: number | null;
  baseManaSupply: number | null;
  commandment: number | null;
  atk: number | null;
  hp: number | null;
  durability: number | null;
};
/** What affects a card of the board: its keywords, and what other cards do to it. The ones that are the same are told once. */
export type CardModifier = {
  key: string;
  name: string;
  description: string;
  /** how many times it applies */
  count: number;
  /** the names of the other cards that it comes from */
  sources: string[];
};
export type BattleMinion = {
  id: string;
  kind: 'MINION';
  face: CardFace;
  commandment: number;
  atk: number;
  hp: number;
  baseCommandment: number;
  baseAtk: number;
  baseMaxHp: number;
  maxHp: number;
  isExhausted: boolean;
  hasMovedThisTurn: boolean;
  keywords?: UnitKeywords;
  modifiers: CardModifier[];
};
export type BattleArtifact = {
  id: string;
  kind: 'ARTIFACT';
  face: CardFace;
  durability: number;
  baseDurability: number;
  isExhausted: boolean;
  keywords?: UnitKeywords;
  modifiers: CardModifier[];
};
export type Occupant = BattleMinion | BattleArtifact;
export type HandCard = {
  id: string;
  face: CardFace;
  /** what playing it takes from the mana */
  cost: number;
  /** it disappears at the end of the turn */
  isFleeting: boolean;
  /** played now, it would have the additional effect of its Enhance */
  isEnhanced: boolean;
};
export type BattleSpace = { id: string; occupant: Occupant | null };
export type SetSecret = {
  /** of its card */
  id?: string;
  /** it's one of the opponent's when there is none: what it is isn't known */
  face: CardFace | null;
  /** it's about to be revealed */
  isTriggered?: boolean;
  /** what is left to pay when it triggers, for the ones that are known */
  owed?: number;
};
export type BattleSide = 'mine' | 'theirs';
export type BattlePlayer = {
  id: string;
  side: BattleSide;
  name: string;
  avatar: string;
  victoryPoints: number;
  mana: number;
  reserveSize: number;
  handSize: number;
  remainingCardsInMainDeck: number;
  /** the last card is on top */
  discardPile: HandCard[];
  banishPile: HandCard[];
  base: BattleSpace[];
  hand: HandCard[];
  /** for the hand of an opponent who has to show it: the cards that aren't known are missing */
  shownHand?: (CardFace | null)[];
};
/** The effects given to a battlefield that change its ground, by the type of their modifier: whether they are for one player. */
export const FIELD_EFFECTS = {
  tremor: { hasSide: false },
  'blinding-snowstorm': { hasSide: false },
  'entropic-decay': { hasSide: false },
  bellow: { hasSide: true },
  'lasting-judgment': { hasSide: true },
  'dynasty-standard': { hasSide: true }
} satisfies Record<string, { hasSide: boolean }>;
export type FieldEffectType = keyof typeof FIELD_EFFECTS;
export type FieldEffect = {
  type: FieldEffectType;
  /** of the player it's for, when it's not for both */
  side: BattleSide | 'both';
};
export type BattleField = {
  id: 'left' | 'right';
  location: CardFace;
  /** of its card: there is none while the Locations rotate, and `location` is still the last one */
  locationId?: string;
  locationModifiers: CardModifier[];
  mood: MoodId;
  effects: FieldEffect[];
  spaces: Record<BattleSide, BattleSpace[]>;
  secret: Record<BattleSide, SetSecret | null>;
  /** gained by the minions that scored there this turn */
  influence: Record<BattleSide, number>;
};
export type Battle = {
  pointsToWin: number;
  /** from 1, or 0 before the first one */
  turn: number;
  maxTurns: number;
  hasInitiative: boolean;
  /** who has passed, as long as nobody has done anything since */
  passed: BattleSide | null;
  players: Record<BattleSide, BattlePlayer>;
  fields: BattleField[];
};

/** Who would win the battlefield now. */
export const leaderOf = (field: BattleField): BattleSide | null => {
  const { mine, theirs } = field.influence;
  if (mine === theirs) return null;
  return mine > theirs ? 'mine' : 'theirs';
};
/** The id of the place where a minion is dropped to score. */
export const scoreId = (field: Pick<BattleField, 'id'>) => `score-${field.id}`;
/** The place of a secret on the board. */
export const secretId = (field: Pick<BattleField, 'id'>, side: BattleSide) =>
  `${field.id}-${side}`;

/** Every space of the board, with where it is. */
export const spacesOf = ({ players, fields }: Battle) =>
  (['mine', 'theirs'] as const).flatMap(side => [
    ...players[side].base.map(space => ({ space, side, field: null })),
    ...fields.flatMap(field =>
      field.spaces[side].map(space => ({ space, side, field }))
    )
  ]);
export const spaceAt = (battle: Battle, spaceId: string) =>
  spacesOf(battle).find(({ space }) => space.id === spaceId) ?? null;
export const occupantAt = (battle: Battle, spaceId: string) =>
  spaceAt(battle, spaceId)?.space.occupant ?? null;

/** A card that is on the board, with the numbers it has now. */
export const faceOnBoard = (unit: Occupant): CardFace => {
  if (unit.kind === 'ARTIFACT') {
    return { ...unit.face, durability: unit.durability };
  }
  const { face, commandment, atk, hp } = unit;
  return { ...face, commandment, atk, hp };
};
/** It takes a space of the board, rather than being cast. */
export const isPlaced = ({ face }: Pick<HandCard, 'face'>) =>
  face.kind === 'MINION' || face.kind === 'ARTIFACT';
