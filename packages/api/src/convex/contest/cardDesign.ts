import { DomainError } from '../utils/error';
import { getCardTextProblem, stripCardTags } from './cardText';
import {
  CARD_DESIGN_NAME_MAX_LENGTH,
  CARD_DESIGN_RAW_TEXT_MAX_LENGTH,
  CARD_DESIGN_STAT_MAX,
  CARD_DESIGN_TEXT_MAX_LENGTH
} from './contest.constants';
import type { CardDesign } from './contest.schemas';

const STATS = {
  manaCost: 'mana cost',
  manaSupply: 'supply',
  commandment: 'influence',
  atk: 'attack',
  maxHp: 'health'
} as const;

const isStat = (value: number) =>
  Number.isInteger(value) && value >= 0 && value <= CARD_DESIGN_STAT_MAX;

/** Why the card can't be submitted, null when it can. */
export const getCardDesignProblem = (card: CardDesign): string | null => {
  const name = card.name.trim();
  if (!name) return 'Give your card a name';
  if (name.length > CARD_DESIGN_NAME_MAX_LENGTH) {
    return `The name can’t be longer than ${CARD_DESIGN_NAME_MAX_LENGTH} characters`;
  }

  if (
    stripCardTags(card.description).length > CARD_DESIGN_TEXT_MAX_LENGTH ||
    card.description.length > CARD_DESIGN_RAW_TEXT_MAX_LENGTH
  ) {
    return `The card text can’t be longer than ${CARD_DESIGN_TEXT_MAX_LENGTH} characters`;
  }
  const textProblem = getCardTextProblem(card.description);
  if (textProblem) return textProblem;

  for (const [stat, label] of Object.entries(STATS)) {
    if (!isStat(card[stat as keyof typeof STATS])) {
      return `The ${label} has to be a whole number from 0 to ${CARD_DESIGN_STAT_MAX}`;
    }
  }

  // which sprites exist is only known by the client, which shows another one in place of those it doesn't have
  if (!/^minions\/[\w-]{1,60}$/.test(card.spriteId)) return 'Choose a sprite';

  return null;
};

/** The card as it is stored. */
export const parseCardDesign = (card: CardDesign): CardDesign => {
  const problem = getCardDesignProblem(card);
  if (problem) throw new DomainError(problem);

  return { ...card, name: card.name.trim(), description: card.description.trim() };
};
