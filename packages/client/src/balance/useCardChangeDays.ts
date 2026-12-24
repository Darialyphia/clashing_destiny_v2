import { api } from '@game/api';
import { isDefined } from '@game/shared';
import { useConvexQuery } from '@/convex/composables';
import { summarizeCardChange } from './card-change-summary';
import { cardVersion } from './card-version';
import { formatChangeDay } from './change-day';

/** The days when cards were changed or added, most recent first. */
export const useCardChangeDays = () => {
  const { data } = useConvexQuery(api.balance.recentCardChanges, {});

  return computed(() =>
    (data.value ?? [])
      .map(({ day, changes, newCards }) => ({
        id: day,
        label: formatChangeDay(day),
        changes: changes
          .map(({ cardId, before, after }) => {
            const beforeCard = cardVersion(cardId, before);
            const afterCard = cardVersion(cardId, after);
            if (!beforeCard || !afterCard) return null;
            return {
              cardId,
              before: beforeCard,
              after: afterCard,
              summary: summarizeCardChange(before, after)
            };
          })
          .filter(isDefined),
        newCards: newCards
          .map(({ cardId, snapshot }) => cardVersion(cardId, snapshot))
          .filter(isDefined)
      }))
      .map(day => ({ ...day, count: day.changes.length + day.newCards.length }))
      .filter(day => day.count > 0)
  );
};

export type CardChangeDay = ReturnType<
  typeof useCardChangeDays
>['value'][number];
