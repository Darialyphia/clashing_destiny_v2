import type { UserId } from '../../users/entities/user.entity';
import type { BoosterPackId } from '../entities/booster-pack.entity';
import type { RerollResult } from '../card.constants';

export class BoosterPackCardRerolledEvent {
  static EVENT_NAME = 'boosterPackCardRerolled' as const;

  constructor(
    readonly data: {
      userId: UserId;
      packId: BoosterPackId;
      packType: string;
      slot: number;
      from: RerollResult['from'];
      to: RerollResult['to'];
    }
  ) {}
}
