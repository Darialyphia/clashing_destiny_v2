import type { CardChange } from '@game/api';
import {
  FACTIONS,
  type FactionId
} from '@game/engine/src/card/factions/factions';
import { isDefined, uppercaseFirstLetter, type Nullable } from '@game/shared';
import { diffText, type TextDiffPart } from './text-diff';

type CardSnapshot = CardChange['before'];

export type CardChangeSummary = {
  stats: { label: string; before: string; after: string }[];
  // the description, then the abilities
  texts: TextDiffPart[][];
};

/** The text of a card without its markup. What is displayed as a badge or an icon is put into words. */
export const toPlainText = (text: string) =>
  text
    .replace(/<br\s*\/?>/g, ' ')
    .replace(
      /<rt-location locations="?([\w,]+)"?\s*>/g,
      (_, locations: string) =>
        `In ${locations.toLowerCase().replaceAll(',', ', ')}`
    )
    .replace(/<\/rt-mana>/g, ' mana')
    // badges are followed by what they apply to, with or without a colon
    .replace(/<\/rt-(?:trigger|timing|location)>(?!\s*:)/g, ': ')
    // "<rt-keyword>Protector</rt-keyword>Draw a card"
    .replace(/<\/[\w-]+>(?=[A-Z])/g, ' ')
    .replace(/<\/?[\w-]+[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .replace(/ (?=[.,:;])/g, '')
    .trim();

const abilityText = (ability: CardSnapshot['abilities'][number]) => {
  const costs = [
    ability.shouldExhaust && 'Exhaust',
    ability.manaCost > 0 && `${ability.manaCost} mana`
  ].filter(Boolean);
  const description = toPlainText(ability.description);

  return costs.length ? `${costs.join(', ')}: ${description}` : description;
};

const factionName = (factionId: Nullable<string>) =>
  factionId ? (FACTIONS[factionId as FactionId]?.name ?? factionId) : null;

export const summarizeCardChange = (
  before: CardSnapshot,
  after: CardSnapshot
): CardChangeSummary => {
  const fields: [
    label: string,
    before: Nullable<string | number>,
    after: Nullable<string | number>
  ][] = [
    [
      'Type',
      uppercaseFirstLetter(before.kind.toLowerCase()),
      uppercaseFirstLetter(after.kind.toLowerCase())
    ],
    ['Faction', factionName(before.factionId), factionName(after.factionId)],
    ['Cost', before.manaCost, after.manaCost],
    ['Supply', before.manaSupply, after.manaSupply],
    ['Influence', before.commandment, after.commandment],
    ['Attack', before.atk, after.atk],
    ['Health', before.maxHp, after.maxHp],
    ['Durability', before.durability, after.durability]
  ];
  const display = (value: Nullable<string | number>) =>
    isDefined(value) ? String(value) : 'none';

  const abilityIds = new Set(
    [...before.abilities, ...after.abilities].map(ability => ability.id)
  );
  const findAbilityText = (snapshot: CardSnapshot, id: string) => {
    const ability = snapshot.abilities.find(ability => ability.id === id);
    return ability ? abilityText(ability) : '';
  };

  return {
    stats: fields
      .filter(([, before, after]) => before !== after)
      .map(([label, before, after]) => ({
        label,
        before: display(before),
        after: display(after)
      })),
    texts: [
      diffText(toPlainText(before.description), toPlainText(after.description)),
      ...[...abilityIds].map(id =>
        diffText(findAbilityText(before, id), findAbilityText(after, id))
      )
    ].filter(parts => parts.length > 0)
  };
};
