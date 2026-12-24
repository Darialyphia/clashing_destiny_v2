import { isDefined, isFunction, type Nullable } from '@game/shared';
import type { AnyAbility, CardBlueprint } from './card-blueprint';
import type { CardKind, Rarity } from './card.enums';
import type { FactionId } from './factions/factions';

/**
 * What players can read on a card, as plain data: comparing the snapshots of two versions of the game tells
 * which cards changed, and a snapshot laid over a blueprint shows the card as it was.
 *
 * Fields that the card doesn't show (level, exp, speed...) are left out on purpose: a change to one of them would
 * be displayed as two identical cards.
 */
export type CardSnapshot = {
  name: string;
  description: string;
  kind: CardKind;
  rarity: Rarity;
  // the fields below are null on the kinds of cards that don't have them
  factionId: Nullable<FactionId>;
  manaCost: Nullable<number>;
  manaSupply: Nullable<number>;
  atk: Nullable<number>;
  maxHp: Nullable<number>;
  commandment: Nullable<number>;
  durability: Nullable<number>;
  abilities: {
    id: string;
    manaCost: number;
    description: string;
    shouldExhaust: boolean;
  }[];
};

export const takeCardSnapshot = (blueprint: CardBlueprint): CardSnapshot => {
  const fields = blueprint as Partial<Omit<CardSnapshot, 'abilities'>> & {
    abilities?: AnyAbility[];
  };
  const optional = <T>(value: T | undefined) => (isDefined(value) ? value : null);

  return {
    name: blueprint.name,
    description: isFunction(blueprint.description)
      ? blueprint.description()
      : blueprint.description,
    kind: blueprint.kind,
    rarity: blueprint.rarity,
    factionId: optional(fields.factionId),
    manaCost: optional(fields.manaCost),
    manaSupply: optional(fields.manaSupply),
    atk: optional(fields.atk),
    maxHp: optional(fields.maxHp),
    commandment: optional(fields.commandment),
    durability: optional(fields.durability),
    abilities: (fields.abilities ?? []).map(ability => ({
      id: ability.id,
      manaCost: ability.manaCost,
      description: ability.description,
      shouldExhaust: !!ability.shouldExhaust
    }))
  };
};
