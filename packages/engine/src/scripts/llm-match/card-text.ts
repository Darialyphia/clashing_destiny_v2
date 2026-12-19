import type { CardBlueprint } from '../../card/card-blueprint';
import { CARD_KINDS } from '../../card/card.enums';
import { KEYWORDS } from '../../card/card-keywords';
import { CARDS_DICTIONARY } from '../../card/sets';

const getDescription = ({ description }: { description: string | (() => string) }) =>
  typeof description === 'string' ? description : description();

const toPlainText = (html: string) =>
  html
    // these tags say where an effect is active
    .replace(
      /<rt-location locations="([^"]*)"><\/rt-location>/g,
      (_, locations) => `(While in: ${locations})`
    )
    // players tell triggers from the rest of the text by their style
    .replace(/<\/rt-(trigger|timing)>:?/g, ': ')
    .replace(/<rt-mana>(\d+)<\/rt-mana>/g, '$1 mana')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,:])/g, '$1')
    .trim();

const describeAbilities = (blueprint: CardBlueprint) =>
  'abilities' in blueprint
    ? (blueprint.abilities as Array<any>).map(
        ability =>
          `Ability (${ability.manaCost} mana${ability.shouldExhaust ? ', exhausts this card' : ''}): ${toPlainText(getDescription(ability))}`
      )
    : [];

export const describeBlueprint = (blueprint: CardBlueprint) => {
  const stats =
    blueprint.kind === CARD_KINDS.MINION
      ? ` ${blueprint.commandment}/${blueprint.atk}/${blueprint.maxHp}`
      : blueprint.kind === CARD_KINDS.ARTIFACT
        ? ` durability ${blueprint.durability}`
        : '';
  const costs =
    'manaCost' in blueprint
      ? `, cost ${blueprint.manaCost}, supply ${blueprint.manaSupply}`
      : '';
  const text = [toPlainText(getDescription(blueprint)), ...describeAbilities(blueprint)]
    .filter(Boolean)
    .join(' ');
  return `${blueprint.name} [${blueprint.kind.toLowerCase()}${stats}${costs}] ${text || 'No effect.'}`;
};

export const describeDeck = (copies: Record<string, number>) =>
  Object.entries(copies)
    .map(([id, count]) => `- ${count}x ${describeBlueprint(CARDS_DICTIONARY[id])}`)
    .join('\n');

// the cards that are in neither deck but that a card of these decks mentions, like summoned minions
export const describeMentionedCards = (decks: Array<Record<string, number>>) => {
  const deckIds = new Set(decks.flatMap(copies => Object.keys(copies)));
  const names = new Set(
    [...deckIds].flatMap(id => {
      const blueprint = CARDS_DICTIONARY[id];
      const abilities = 'abilities' in blueprint ? (blueprint.abilities as any[]) : [];
      const texts = [blueprint, ...abilities].map(getDescription).join();
      return [...texts.matchAll(/<rt-card>([^<]+)<\/rt-card>/g)].map(match => match[1]);
    })
  );
  return Object.values(CARDS_DICTIONARY)
    .filter(blueprint => names.has(blueprint.name) && !deckIds.has(blueprint.id))
    .map(blueprint => `- ${describeBlueprint(blueprint)}`)
    .join('\n');
};

export const describeKeywords = () =>
  Object.values(KEYWORDS)
    .map(keyword => `- ${keyword.name}: ${keyword.description}`)
    .join('\n');

export const describeLocationText = (blueprint: CardBlueprint) =>
  `${blueprint.name}: ${toPlainText(getDescription(blueprint))}`;
