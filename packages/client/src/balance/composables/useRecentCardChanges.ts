import { api } from '@game/api';
import { isDefined } from '@game/shared';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { useConvexQuery } from '@/convex/composables';
import {
  summarizeCardChange,
  type CardChangeSummary
} from '../card-change-summary';
import { cardVersion } from '../card-version';

export type CardChangeEntry = {
  id: string;
  after: CardBlueprint;
  /** null for a new card */
  change: { before: CardBlueprint; summary: CardChangeSummary } | null;
};

/** The cards changed or added by the last updates, most recent day first: undefined while loading. */
export const useRecentCardChanges = () => {
  const { data } = useConvexQuery(api.balance.recentCardChanges, {});

  const days = computed(() => {
    if (data.value === undefined) return undefined;

    return (data.value ?? [])
      .map(({ day, changes, newCards }) => {
        const changed = changes.map(
          ({ cardId, before, after }): CardChangeEntry | null => {
            const beforeCard = cardVersion(cardId, before);
            const afterCard = cardVersion(cardId, after);
            if (!beforeCard || !afterCard) return null;
            return {
              id: cardId,
              after: afterCard,
              change: {
                before: beforeCard,
                summary: summarizeCardChange(before, after)
              }
            };
          }
        );
        const added = newCards.map(
          ({ cardId, snapshot }): CardChangeEntry | null => {
            const card = cardVersion(cardId, snapshot);
            return card && { id: cardId, after: card, change: null };
          }
        );
        return {
          id: String(day),
          day,
          entries: [...changed, ...added].filter(isDefined)
        };
      })
      .filter(({ entries }) => entries.length > 0);
  });

  return { days };
};
