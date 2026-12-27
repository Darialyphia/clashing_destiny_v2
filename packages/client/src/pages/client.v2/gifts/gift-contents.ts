import { CURRENCY_TYPES, GIFT_KINDS, type CurrencyType } from '@game/api';
import { premadeDecks } from '@game/api/src/convex/deck/premadeDecks';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import type { useGifts } from '@/player/composables/useGifts';
import { CURRENCIES } from '@/client-v2/currencies';
import { REVEALS } from '../collection/card-pool';

export type Gift = NonNullable<
  ReturnType<typeof useGifts>['data']['value']
>[number];

/** One thing a gift holds, ready to be shown. */
export type Reward =
  | { kind: 'currency'; currency: CurrencyType; amount: number }
  | { kind: 'card'; card: CardBlueprint; isFoil: boolean; amount: number }
  | { kind: 'deck'; name: string; cover: CardBlueprint; cardCount: number };

export const rewardsOf = (gift: Gift): Reward[] =>
  gift.contents.flatMap((content): Reward[] => {
    if (content.kind === GIFT_KINDS.CARDS) {
      return content.cards.flatMap(({ blueprintId, isFoil, amount }) => {
        const card = CARDS_DICTIONARY[blueprintId];
        return card ? [{ kind: 'card', card, isFoil, amount }] : [];
      });
    }
    if (content.kind === GIFT_KINDS.DECK) {
      const deck = premadeDecks.find(({ id }) => id === content.deckId);
      if (!deck) return [];
      return [
        {
          kind: 'deck',
          name: deck.name,
          cover: CARDS_DICTIONARY[deck.coverBlueprintId],
          cardCount: deck.mainDeck.reduce((sum, { copies }) => sum + copies, 0)
        }
      ];
    }
    return [
      {
        kind: 'currency',
        currency:
          content.kind === GIFT_KINDS.GOLD
            ? CURRENCY_TYPES.GOLD
            : CURRENCY_TYPES.CRAFTING_SHARDS,
        amount: content.amount
      }
    ];
  });

const describe = (reward: Reward) => {
  if (reward.kind === 'deck') {
    return `${reward.name}, a deck of ${reward.cardCount} cards`;
  }
  if (reward.kind === 'card') {
    const count = reward.amount > 1 ? ` ×${reward.amount}` : '';
    return `${reward.card.name}${count}${reward.isFoil ? ' (foil)' : ''}`;
  }
  return `${reward.amount} ${CURRENCIES[reward.currency].name}`;
};
const NAMED_CARDS = 3;
export const summaryOf = (gift: Gift) => {
  const rewards = rewardsOf(gift);
  const cards = rewards.filter(reward => reward.kind === 'card');
  if (cards.length <= NAMED_CARDS) return rewards.map(describe).join(', ');
  const count = cards.reduce((sum, { amount }) => sum + amount, 0);
  return [
    ...rewards.filter(reward => reward.kind !== 'card').map(describe),
    `${count} cards`
  ].join(', ');
};

/** the order they are shown in: the currencies, the decks, then the rarest cards */
export const rankOf = (reward: Reward) => {
  if (reward.kind === 'currency') return 10;
  return reward.kind === 'deck' ? 9 : REVEALS[reward.card.rarity].rank;
};
export const sparksOf = (reward: Reward) => {
  if (reward.kind === 'deck') return ['#ffffff', '#45e6f5', '#ffd36b'];
  return reward.kind === 'card'
    ? REVEALS[reward.card.rarity].colors
    : CURRENCIES[reward.currency].colors;
};

// --- the wrapping: gifts don't have one of their own, so each keeps the same one for good
const ART = import.meta.glob<string>('./art/*.png', {
  eager: true,
  import: 'default'
});
const PAPERS = [
  { name: 'royal', sparks: ['#ffffff', '#5b8cff', '#ffd36b'] },
  { name: 'crimson', sparks: ['#ffffff', '#ff5a6e', '#ffd36b'] },
  { name: 'blossom', sparks: ['#ffffff', '#ff9fd2', '#ee6aa8'] },
  { name: 'emerald', sparks: ['#ffffff', '#5fe39b', '#ffd36b'] }
];
export const paperOf = ({ id }: Gift) => {
  const sum = [...id].reduce(
    (total, character) => total + character.charCodeAt(0),
    0
  );
  const { name, sparks } = PAPERS[sum % PAPERS.length];
  return {
    box: ART[`./art/${name}-box.png`],
    lid: ART[`./art/${name}-lid.png`],
    sparks
  };
};
