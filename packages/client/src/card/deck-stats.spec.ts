import { describe, expect, it } from 'vitest';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import { CARD_SET_DICTIONARY } from '@game/engine/src/card/sets';
import { isFunction } from '@game/shared';
import {
  getAffordOdds,
  getDrawOdds,
  getHandStats,
  toStatCards,
  type DeckStatCard
} from './deck-stats';
import { costInDeck } from './deck-supply';

const card = (cost: number, supply: number, copies: number): DeckStatCard => ({
  blueprint: { id: `${cost}-${supply}-${copies}` } as CardBlueprint,
  cost,
  supply,
  copies
});

/** every hand, card by card */
const bruteForce = (cards: DeckStatCard[], size: number) => {
  const deck = cards.flatMap(c => Array.from({ length: c.copies }, () => c));
  const hands: DeckStatCard[][] = [];
  const pick = (from: number, hand: DeckStatCard[]) => {
    if (hand.length === size) return void hands.push(hand);
    for (let i = from; i < deck.length; i++) pick(i + 1, [...hand, deck[i]]);
  };
  pick(0, []);
  const manaOf = (hand: DeckStatCard[]) =>
    hand.reduce((total, c) => total + c.supply, 0);
  const spentBy = (hand: DeckStatCard[]) => {
    let best = 0;
    for (let mask = 0; mask < 2 ** hand.length; mask++) {
      const cost = hand.reduce(
        (t, c, i) => t + (mask & (1 << i) ? c.cost : 0),
        0
      );
      if (cost <= manaOf(hand)) best = Math.max(best, cost);
    }
    return best;
  };
  const average = (value: (hand: DeckStatCard[]) => number) =>
    hands.reduce((total, hand) => total + value(hand), 0) / hands.length;
  return { hands, manaOf, spentBy, average };
};

describe('deck stats', () => {
  const deck = [card(1, 1, 4), card(2, 2, 3), card(5, 1, 3), card(9, 0, 4)];

  it('agrees with going through every hand', () => {
    const stats = getHandStats(deck, 5)!;
    const { manaOf, spentBy, average } = bruteForce(deck, 5);
    expect(stats.averageMana).toBeCloseTo(average(manaOf));
    expect(stats.averageSpent).toBeCloseTo(average(spentBy));
    expect(stats.averageCost).toBeCloseTo(
      average(hand => hand.reduce((total, c) => total + c.cost, 0))
    );
    stats.manaOdds.forEach((odds, mana) =>
      expect(odds).toBeCloseTo(average(hand => +(manaOf(hand) >= mana)))
    );
    expect(stats.manaOdds[0]).toBeCloseTo(1);
  });

  it('knows how often a drawn card can be played', () => {
    const [, , wanted] = deck;
    const { hands, manaOf } = bruteForce(deck, 5);
    // each hand counts once per copy of the card in it
    let drawn = 0;
    let affordable = 0;
    for (const hand of hands) {
      const copies = hand.filter(c => c === wanted).length;
      drawn += copies;
      if (manaOf(hand) >= wanted.cost) affordable += copies;
    }
    expect(getAffordOdds(deck, wanted, 5)).toBeCloseTo(affordable / drawn);
  });

  it('knows how often a card is drawn', () => {
    expect(getDrawOdds(30, 2, 5)).toBeCloseTo(1 - (25 * 24) / (30 * 29));
    expect(getDrawOdds(30, 0, 5)).toBe(0);
    expect(getDrawOdds(30, 30, 5)).toBe(1);
    expect(getDrawOdds(6, 1, 8)).toBe(1);
  });

  it('has no stats for a deck that can’t fill a hand', () => {
    expect(getHandStats([card(1, 1, 4)], 5)).toBeNull();
  });

  it('adds up the copies of a card, without the locations', () => {
    const { cards } = CARD_SET_DICTIONARY.CORE;
    const minion = cards.find(c => c.kind === 'MINION')!;
    const location = cards.find(c => c.kind === 'LOCATION')!;
    const [only, ...others] = toStatCards(
      [
        { blueprint: minion, copies: 1 },
        { blueprint: location, copies: 1 },
        { blueprint: minion, copies: 1 }
      ],
      null
    );
    expect(only.copies).toBe(2);
    expect(others).toEqual([]);
  });

  it('adds Loyalty to the cost of Off-faction cards only', () => {
    const loyal = Object.values(CARD_SET_DICTIONARY)
      .flatMap(set => set.cards)
      .filter(({ description }) =>
        (isFunction(description) ? description() : description).includes(
          'Loyalty'
        )
      );
    expect(loyal.length).toBeGreaterThan(0);
    for (const blueprint of loyal) {
      if (!('manaCost' in blueprint)) continue;
      const other = Object.values(FACTION_IDS).find(
        id => id !== blueprint.factionId && id !== FACTION_IDS.NEUTRAL
      )!;
      expect(costInDeck(blueprint, blueprint.factionId)).toBe(
        blueprint.manaCost
      );
      expect(costInDeck(blueprint, other)).toBeGreaterThan(blueprint.manaCost);
    }
  });
});
