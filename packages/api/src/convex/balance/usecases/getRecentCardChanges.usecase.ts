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

export type NewCard = {
  cardId: string;
  // as of the end of the day it was added
  snapshot: StoredCardSnapshot;
};

/** Most recent day first, without the days where no card was changed or added. */
export type GetRecentCardChangesOutput = {
  // midnight UTC
  day: number;
  changes: CardChange[];
  newCards: NewCard[];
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

    const days = new Map<number, GetRecentCardChangesOutput[number]>();
    for (const { day, cardId, before, after, isHidden } of recorded) {
      if (isHidden) continue;
      const output = days.get(day) ?? { day, changes: [], newCards: [] };
      if (before) output.changes.push({ cardId, before, after });
      else output.newCards.push({ cardId, snapshot: after });
      days.set(day, output);
    }

    return [...days.values()].map(({ day, changes, newCards }) => ({
      day,
      changes: changes.sort((a, b) => a.after.name.localeCompare(b.after.name)),
      newCards: newCards.sort((a, b) => a.snapshot.name.localeCompare(b.snapshot.name))
    }));
  }
}
