import { partition, sumBy } from 'lodash-es';
import { api, CRAFTING_COST_PER_RARITY } from '@game/api';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { useAuth, useAuthedQuery } from '@/auth/composables/useAuth';
import {
  decodeDeckCode,
  resolveDeckCards,
  resolveDeckImport
} from '@/card/deck-code';
import {
  ALL_CARDS,
  type PoolCard
} from '@/pages/client.v2/collection/card-pool';

export type DeckCard = { blueprint: PoolCard; copies: number };

/** In shards. The code doesn't tell the foils: they count as regular cards. */
const costOf = ({ collectable, rarity }: PoolCard) =>
  collectable ? CRAFTING_COST_PER_RARITY[rarity] : 0;
export const craftingCostOf = (cards: DeckCard[]) =>
  sumBy(cards, ({ blueprint, copies }) => costOf(blueprint) * copies);

/** The deck of a code, and what the player who looks at it has of it. */
export const useSharedDeck = (code: () => string) => {
  const decoded = computed(() => decodeDeckCode(code()));

  const deck = computed(() => {
    if (!decoded.value) return null;
    const { factionId, cards } = resolveDeckCards(decoded.value, ALL_CARDS);
    const sorted = cards.sort(
      (a, b) =>
        (a.blueprint.manaCost ?? 0) - (b.blueprint.manaCost ?? 0) ||
        a.blueprint.name.localeCompare(b.blueprint.name)
    );
    const [locations, main] = partition(
      sorted,
      ({ blueprint }) => blueprint.kind === CARD_KINDS.LOCATION
    );
    return { name: decoded.value.name, factionId, main, locations };
  });

  // --- only for who is logged in: the page is the same for everyone else
  const { sessionId } = useAuth();
  const { data: ownedCards } = useAuthedQuery(api.cards.myCollection, {});
  /** the deck with the cards the player has. Null when logged out, and until their cards are there */
  const owned = computed(() =>
    decoded.value && sessionId.value && ownedCards.value
      ? resolveDeckImport(decoded.value, ownedCards.value, ALL_CARDS)
      : null
  );
  const missingById = computed(
    () =>
      new Map(
        owned.value?.missing.map(({ blueprint, copies }) => [
          blueprint.id,
          copies
        ])
      )
  );
  const missingCopies = (card: PoolCard) => missingById.value.get(card.id) ?? 0;

  const missingCount = computed(() =>
    sumBy([...missingById.value.values()], copies => copies)
  );
  const craftable = computed(() =>
    (owned.value?.missing ?? []).filter(({ blueprint }) => costOf(blueprint))
  );
  const craftableCount = computed(() => sumBy(craftable.value, 'copies'));
  const missingCost = computed(() => craftingCostOf(craftable.value));
  /** all the copies the deck has of the cards to craft */
  const cardsToCraft = computed(() => {
    const ids = new Set(craftable.value.map(({ blueprint }) => blueprint.id));
    return [...(deck.value?.main ?? []), ...(deck.value?.locations ?? [])]
      .filter(({ blueprint }) => ids.has(blueprint.id))
      .map(({ blueprint, copies }) => ({ blueprintId: blueprint.id, copies }));
  });

  return {
    deck,
    isLoggedIn: computed(() => !!sessionId.value),
    owned,
    missingCopies,
    missingCount,
    craftableCount,
    missingCost,
    cardsToCraft
  };
};

export type SharedDeck = ReturnType<typeof useSharedDeck>;
