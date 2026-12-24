import type { UseCase } from '../../usecase';
import { ONE_DAY_IN_MS, startOfUtcDay } from '../../utils/utcDay';
import { CARD_CHANGES_WINDOW_IN_DAYS } from '../balance.constants';
import type { StoredCardSnapshot } from '../balance.schemas';
import type { CardChangeReadRepository } from '../repositories/cardChange.repository';

export type CardChange = {
  cardId: string;
  before: StoredCardSnapshot;
  after: StoredCardSnapshot;
};

/** Most recent day first, without the days where no card changed. */
export type GetRecentCardChangesOutput = {
  // midnight UTC
  day: number;
  changes: CardChange[];
}[];

export class GetRecentCardChangesUseCase
  implements UseCase<never, GetRecentCardChangesOutput>
{
  static INJECTION_KEY = 'getRecentCardChangesUseCase' as const;

  constructor(private ctx: { cardChangeReadRepo: CardChangeReadRepository }) {}

  async execute(): Promise<GetRecentCardChangesOutput> {
    const firstDay =
      startOfUtcDay(Date.now()) - (CARD_CHANGES_WINDOW_IN_DAYS - 1) * ONE_DAY_IN_MS;
    const recorded = await this.ctx.cardChangeReadRepo.getSince(firstDay);

    const changesByDay = new Map<number, CardChange[]>();
    for (const { day, cardId, before, after, isHidden } of recorded) {
      if (isHidden) continue;
      const changes = changesByDay.get(day) ?? [];
      changes.push({ cardId, before, after });
      changesByDay.set(day, changes);
    }

    return [...changesByDay].map(([day, changes]) => ({
      day,
      changes: changes.sort((a, b) => a.after.name.localeCompare(b.after.name))
    }));
  }
}
