import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import type { ModifierViewModel } from '@game/engine/src/client/view-models/modifier.model';
import type { AbilityViewModel } from '@game/engine/src/client/view-models/ability.model';
import type { BoardSpaceViewModel } from '@game/engine/src/client/view-models/board-space.model';
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import type { GameClientState } from '@game/engine/src/client/controllers/state-controller';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { KEYWORDS } from '@game/engine/src/card/card-keywords';
import { isDefined } from '@game/shared';
import { formatAbilityText } from '@/utils/formatters';
import { boardKeywordsOf } from '../../components/BoardCard/useBoardCardKeywords';
import {
  FIELD_EFFECTS,
  type BattleSide,
  type CardFace,
  type CardModifier,
  type FieldEffect,
  type FieldEffectType,
  type HandCard,
  type Occupant
} from '../battle';

/**
 * Finds what the game is made of.
 * The entities are looked up in the state every time, and not through each other: that's how a change is noticed.
 * They are read outside of Vue's proxies, as there are too many of their properties to follow each of them.
 */
export const makeFinder = (state: GameClientState) => {
  const find = <T>(id: string | null | undefined) =>
    isDefined(id) ? (toRaw(state.entities[id]) as T | undefined) : undefined;
  return {
    card: (id: string | null | undefined) => find<CardViewModel>(id),
    player: (id: string) => find<PlayerViewModel>(id),
    space: (id: string) => find<BoardSpaceViewModel>(id),
    modifier: (id: string) => find<ModifierViewModel>(id),
    ability: (id: string) => find<AbilityViewModel>(id)
  };
};
export type Finder = ReturnType<typeof makeFinder>;

const idsOf = (card: CardViewModel, key: 'abilities' | 'modifiers') =>
  ((card.serialize() as unknown as Record<string, string[]>)[key] ??
    []) as string[];
export const abilitiesOfCard = (card: CardViewModel, find: Finder) =>
  idsOf(card, 'abilities').map(find.ability).filter(isDefined);

export const faceOfCard = (card: CardViewModel, find: Finder): CardFace => ({
  name: card.name,
  description: card.description,
  abilities: abilitiesOfCard(card, find)
    .filter(ability => !ability.isHiddenOnCard)
    .map(ability => formatAbilityText(ability)),
  kind: card.kind,
  rarity: card.rarity,
  faction: card.factionId as CardFace['faction'],
  art: card.art,
  isFoil: card.isFoil,
  skinId: card.cardSkinId,
  sounds: card.sounds,
  manaCost: card.manaCost,
  baseManaCost: card.baseManaCost,
  manaSupply: card.manaSupply,
  baseManaSupply: card.baseManaSupply ?? null,
  commandment: card.commandment,
  atk: card.atk,
  hp: card.maxHp,
  durability: card.durability
});

export const handCardOf = (card: CardViewModel, find: Finder): HandCard => ({
  id: card.id,
  face: faceOfCard(card, find),
  cost: card.upfrontCost ?? 0,
  isFleeting: card.keywords.includes(KEYWORDS.FLEETING.id),
  isEnhanced: idsOf(card, 'modifiers')
    .map(find.modifier)
    .some(
      modifier =>
        modifier?.modifierType === KEYWORDS.ENHANCE.id && modifier.isActive
    )
});

// the piles only grow: what is in them is the same from one moment to the next
const pileCards = new WeakMap<object, HandCard>();
export const pileCardOf = (card: CardViewModel, find: Finder): HandCard => {
  const data = toRaw(card.serialize());
  const known = pileCards.get(data);
  if (known) return known;
  const made = handCardOf(card, find);
  pileCards.set(data, made);
  return made;
};

/** The ones a player can read: the others are only there to make the cards work. */
export const modifiersOfCard = (
  card: CardViewModel,
  find: Finder
): CardModifier[] => {
  // unrevealed cards must not tell anything about themselves
  if (!card.isRevealed) return [];
  const made = new Map<string, CardModifier>();
  idsOf(card, 'modifiers')
    .map(find.modifier)
    .filter(isDefined)
    .forEach(modifier => {
      const { name, description, stacks } = modifier;
      if (!name || !description || !modifier.isEnabled || stacks <= 0) return;
      const key = [modifier.groupKey, name, description].join('|');
      const known = made.get(key) ?? {
        key,
        name,
        description,
        count: 0,
        sources: []
      };
      made.set(key, known);
      // some already have their stacks in their name, like Tough 2
      known.count += name.endsWith(` ${stacks}`) ? 1 : stacks;
      const source = find.card(modifier.serialize().source);
      if (!source || source.id === card.id) return;
      if (!known.sources.includes(source.name)) known.sources.push(source.name);
    });
  return [...made.values()];
};

/** What the effects of a battlefield do to its ground: they are given to its Location. The same one twice looks the same. */
export const effectsOfField = (
  location: CardViewModel,
  find: Finder,
  sideOf: (playerId: string) => BattleSide
): FieldEffect[] => {
  const made = new Map<string, FieldEffect>();
  for (const id of idsOf(location, 'modifiers')) {
    const modifier = find.modifier(id);
    if (!modifier?.isEnabled || !(modifier.modifierType in FIELD_EFFECTS)) {
      continue;
    }
    const type = modifier.modifierType as FieldEffectType;
    const source = find.card(modifier.serialize().source);
    const side =
      FIELD_EFFECTS[type].hasSide && source
        ? sideOf(source.serialize().player)
        : 'both';
    made.set(`${type}-${side}`, { type, side });
  }
  return [...made.values()];
};

/** A card that is on the board, or that is about to be. */
export const occupantOf = (
  card: CardViewModel,
  find: Finder
): Occupant | null => {
  const shared = {
    id: card.id,
    face: faceOfCard(card, find),
    isExhausted: card.isExhausted,
    modifiers: modifiersOfCard(card, find),
    keywords: boardKeywordsOf(
      card,
      idsOf(card, 'modifiers').map(find.modifier).filter(isDefined)
    )
  };
  if (card.kind === CARD_KINDS.ARTIFACT) {
    return {
      ...shared,
      kind: 'ARTIFACT',
      durability: card.durability ?? 0,
      baseDurability: card.maxDurability ?? 0
    };
  }
  if (card.kind !== CARD_KINDS.MINION) return null;
  return {
    ...shared,
    kind: 'MINION',
    commandment: card.commandment ?? 0,
    atk: card.atk ?? 0,
    hp: card.hp ?? 0,
    baseCommandment: card.baseCommandment ?? 0,
    baseAtk: card.baseAtk ?? 0,
    baseMaxHp: card.baseMaxHp ?? 0,
    maxHp: card.maxHp ?? 0,
    hasMovedThisTurn: card.hasMovedThisTurn
  };
};
