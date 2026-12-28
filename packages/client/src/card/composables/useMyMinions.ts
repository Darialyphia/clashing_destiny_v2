import { api } from '@game/api';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import type { MinionBlueprint } from '@game/engine/src/card/card-blueprint';
import { FACTION_ORDER } from '@game/engine/src/card/factions/factions';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import type { Nullable } from '@game/shared';
import { useAuthedQuery } from '@/auth/composables/useAuth';

/** Every minion the player owns, once each: the ones of the given faction first. */
export const useMyMinions = (factionId: MaybeRefOrGetter<Nullable<string>>) => {
  const { data, isLoading } = useAuthedQuery(api.cards.myCollection, {});

  const minions = computed(() => {
    const first = toValue(factionId);
    const rank = (card: MinionBlueprint) =>
      card.factionId === first ? -1 : FACTION_ORDER[card.factionId];
    // a foil and a regular copy of a card show the same sprite
    const ids = new Set((data.value ?? []).map(card => card.blueprintId));
    return [...ids]
      .map(id => CARDS_DICTIONARY[id])
      .filter(
        (card): card is MinionBlueprint => card?.kind === CARD_KINDS.MINION
      )
      .sort(
        (a, b) =>
          rank(a) - rank(b) ||
          a.manaCost - b.manaCost ||
          a.name.localeCompare(b.name)
      );
  });

  return { minions, isLoading };
};
