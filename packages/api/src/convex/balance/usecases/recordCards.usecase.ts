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
 * Compares the cards being deployed to the ones of the previous deploy, and records those that changed.
 *
 * Changes add up over a day: only the difference between the start and the end of it is kept, so a change that is
 * reverted the same day disappears, and so do the adjustments made to a card on the day it is added to the game.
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

    for (const { cardId, snapshot } of cards) {
      const previous = await this.ctx.cardSnapshotRepo.getByCardId(cardId);
      if (!previous) {
        await this.ctx.cardSnapshotRepo.create({ cardId, addedOn: today, snapshot });
        continue;
      }
      if (isEqual(previous.snapshot, snapshot)) continue;

      await this.ctx.cardSnapshotRepo.update(previous._id, snapshot);
      if (previous.addedOn === today) continue;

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

    if (!hasBalanceChange(recorded?.before ?? previous, after)) {
      if (recorded) await this.ctx.cardChangeRepo.delete(recorded._id);
      return;
    }

    if (recorded) {
      await this.ctx.cardChangeRepo.updateAfter(recorded._id, after);
      return;
    }

    await this.ctx.cardChangeRepo.create({ cardId, day, before: previous, after });
  }
}
