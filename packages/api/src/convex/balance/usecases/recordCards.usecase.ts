import { isEqual } from 'lodash-es';
import type { UseCase } from '../../usecase';
import { startOfUtcDay } from '../../utils/utcDay';
import type { StoredCardSnapshot } from '../balance.schemas';
import { hasBalanceChange } from '../hasBalanceChange';
import type { CardChangeRepository } from '../repositories/cardChange.repository';
import type { CardSnapshotRepository } from '../repositories/cardSnapshot.repository';

export type RecordCardsInput = {
  cards: { cardId: string; snapshot: StoredCardSnapshot }[];
};

/**
 * Compares the cards being deployed to the ones of the previous deploy, and records those that changed or were added.
 *
 * Changes add up over a day: only the difference between the start and the end of it is kept. A change that is reverted
 * the same day disappears, and a card that is adjusted on the day it is added is only recorded as a new card.
 */
export class RecordCardsUseCase implements UseCase<RecordCardsInput, void> {
  static INJECTION_KEY = 'recordCardsUseCase' as const;

  constructor(
    private ctx: {
      cardSnapshotRepo: CardSnapshotRepository;
      cardChangeRepo: CardChangeRepository;
    }
  ) {}

  async execute({ cards }: RecordCardsInput) {
    const today = startOfUtcDay(Date.now());
    // The first time cards are recorded, they are all unknown but not new. They come in several batches, so it lasts for the
    // whole day rather than until there is a snapshot.
    const firstDay = await this.ctx.cardSnapshotRepo.getFirstDay();
    const isFirstDay = firstDay === null || firstDay === today;

    for (const { cardId, snapshot } of cards) {
      const previous = await this.ctx.cardSnapshotRepo.getByCardId(cardId);
      if (!previous) {
        await this.ctx.cardSnapshotRepo.create({ cardId, addedOn: today, snapshot });
        if (!isFirstDay) {
          await this.ctx.cardChangeRepo.create({
            cardId,
            day: today,
            before: null,
            after: snapshot
          });
        }
        continue;
      }
      if (isEqual(previous.snapshot, snapshot)) continue;

      await this.ctx.cardSnapshotRepo.update(previous._id, snapshot);
      await this.recordChange(today, cardId, previous.snapshot, snapshot);
    }
  }

  private async recordChange(
    day: number,
    cardId: string,
    previous: StoredCardSnapshot,
    after: StoredCardSnapshot
  ) {
    const recorded = await this.ctx.cardChangeRepo.getByDayAndCardId(day, cardId);
    // null if the card was added today
    const before = recorded ? recorded.before : previous;

    if (before && !hasBalanceChange(before, after)) {
      if (recorded) await this.ctx.cardChangeRepo.delete(recorded._id);
      return;
    }

    if (recorded) {
      await this.ctx.cardChangeRepo.updateAfter(recorded._id, after);
      return;
    }

    await this.ctx.cardChangeRepo.create({ cardId, day, before, after });
  }
}
