import { assert } from '@game/shared';
import type { Doc, Id } from '../../_generated/dataModel';
import { Entity } from '../../shared/entity';
import { DomainError } from '../../utils/error';
import type { UserId } from '../../users/entities/user.entity';
import { BOOSTER_PACK_STATUS, type PackType, type RerollResult } from '../card.constants';

export type BoosterPackId = Id<'boosterPacks'>;
export type BoosterPackDoc = Doc<'boosterPacks'>;

export class BoosterPack extends Entity<BoosterPackId, BoosterPackDoc> {
  get packType(): PackType {
    return this.data.packType;
  }

  get status() {
    return this.data.status;
  }

  get ownerId() {
    return this.data.ownerId;
  }

  get content() {
    return this.data.content;
  }

  get acquiredAt() {
    return this.data.acquiredAt;
  }

  get openedAt() {
    return this.data.openedAt;
  }

  get isOpened() {
    return this.data.status === BOOSTER_PACK_STATUS.OPENED;
  }

  get reroll() {
    return this.data.reroll;
  }

  get canBeRerolled() {
    return this.isOpened && !this.data.reroll;
  }

  isValidSlot(slot: number) {
    return Number.isInteger(slot) && slot >= 0 && slot < this.data.content.length;
  }

  get isPending() {
    return this.data.status === BOOSTER_PACK_STATUS.PENDING;
  }

  isOwnedBy(userId: UserId) {
    return this.data.ownerId === userId;
  }

  /**
   * Records a reroll and replaces the rerolled slot with its new card.
   */
  recordReroll(slot: number, result: RerollResult) {
    assert(this.canBeRerolled, new DomainError('Booster pack cannot be rerolled'));
    assert(this.isValidSlot(slot), new DomainError('Invalid booster pack slot'));
    this.data.content[slot] = {
      blueprintId: result.to.blueprintId,
      isFoil: result.to.isFoil
    };
    this.data.reroll = {
      slot,
      from: result.from,
      to: result.to,
      rerolledAt: Date.now()
    };
  }

  open() {
    assert(this.isPending, 'Booster pack is already opened');
    this.data.status = BOOSTER_PACK_STATUS.OPENED;
    this.data.openedAt = Date.now();
  }
}
