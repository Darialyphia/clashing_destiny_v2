import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import type { FactionId } from '@game/engine/src/card/factions/factions';
import { costInDeck, supplyInDeck } from './deck-supply';

/** A card of the main deck, its foil and regular copies together, with the cost and the Supply it has in that deck. */
export type DeckStatCard = {
  blueprint: CardBlueprint;
  copies: number;
  cost: number;
  supply: number;
};

/** Locations are left out: they are never in the hand. */
export const toStatCards = (
  cards: Array<{ blueprint: CardBlueprint; copies: number }>,
  deckFactionId: FactionId | null
): DeckStatCard[] => {
  const byId = new Map<string, DeckStatCard>();
  for (const { blueprint, copies } of cards) {
    const cost = costInDeck(blueprint, deckFactionId);
    const supply = supplyInDeck(blueprint, deckFactionId);
    if (cost === undefined || supply === undefined) continue;
    const known = byId.get(blueprint.id);
    if (known) known.copies += copies;
    else byId.set(blueprint.id, { blueprint, copies, cost, supply });
  }
  return [...byId.values()].sort(
    (a, b) =>
      a.cost - b.cost || a.blueprint.name.localeCompare(b.blueprint.name)
  );
};

/** the ways to pick some of the items, in any order */
const combinations = (items: number, picked: number) => {
  if (picked > items) return 0;
  let ways = 1;
  for (let i = 1; i <= picked; i++) ways = (ways * (items - picked + i)) / i;
  return ways;
};

const countCards = (cards: DeckStatCard[]) =>
  cards.reduce((total, { copies }) => total + copies, 0);

export type HandStats = {
  /** the total Supply of a hand */
  averageMana: number;
  /** what it takes to play the whole hand */
  averageCost: number;
  /** the most mana that the cards of a hand can use */
  averageSpent: number;
  /** the chance to have at least that much mana, by amount of mana */
  manaOdds: number[];
};

/** Exact, over every hand the deck can give. Null when the deck can't fill a hand. */
export const getHandStats = (
  cards: DeckStatCard[],
  handSize: number
): HandStats | null => {
  const hands = combinations(countCards(cards), handSize);
  if (!hands) return null;

  // cards with the same cost and Supply are the same here: it leaves a few thousand hands to go through
  const groups = new Map<string, DeckStatCard>();
  for (const card of cards) {
    const key = `${card.cost}/${card.supply}`;
    const copies = (groups.get(key)?.copies ?? 0) + card.copies;
    groups.set(key, { ...card, copies });
  }
  const kinds = [...groups.values()];

  let averageCost = 0;
  let averageSpent = 0;
  const exactOdds: number[] = [];

  const visit = (
    index: number,
    left: number,
    ways: number,
    mana: number,
    cost: number,
    /** bit N is set when some cards of the hand cost N together */
    sums: number
  ) => {
    if (left === 0) {
      const odds = ways / hands;
      const affordable = sums & (2 ** (mana + 1) - 1);
      averageCost += cost * odds;
      averageSpent += (31 - Math.clz32(affordable)) * odds;
      exactOdds[mana] = (exactOdds[mana] ?? 0) + odds;
      return;
    }
    if (index === kinds.length) return;
    const kind = kinds[index];
    let nextSums = sums;
    for (let picked = 0; picked <= Math.min(left, kind.copies); picked++) {
      if (picked) nextSums |= nextSums << kind.cost;
      visit(
        index + 1,
        left - picked,
        ways * combinations(kind.copies, picked),
        mana + kind.supply * picked,
        cost + kind.cost * picked,
        nextSums
      );
    }
  };
  visit(0, handSize, 1, 0, 0, 1);

  const manaOdds: number[] = [];
  let atLeast = 0;
  let averageMana = 0;
  for (let mana = exactOdds.length - 1; mana >= 0; mana--) {
    atLeast += exactOdds[mana] ?? 0;
    averageMana += mana * (exactOdds[mana] ?? 0);
    manaOdds[mana] = atLeast;
  }
  return { averageMana, averageCost, averageSpent, manaOdds };
};

/** The chance that a hand with this card in it has the mana to play it. Null when the deck can't fill a hand. */
export const getAffordOdds = (
  cards: DeckStatCard[],
  card: DeckStatCard,
  handSize: number
): number | null => {
  const others = cards.map(other =>
    other === card ? { ...other, copies: other.copies - 1 } : other
  );
  const stats = getHandStats(others, handSize - 1);
  if (!stats) return null;
  return stats.manaOdds[Math.max(0, card.cost - card.supply)] ?? 0;
};

/** The chance that at least one of the wanted cards is among the first ones of the deck. */
export const getDrawOdds = (
  deckSize: number,
  wanted: number,
  seen: number
): number =>
  1 -
  combinations(deckSize - wanted, Math.min(seen, deckSize)) /
    combinations(deckSize, Math.min(seen, deckSize));
