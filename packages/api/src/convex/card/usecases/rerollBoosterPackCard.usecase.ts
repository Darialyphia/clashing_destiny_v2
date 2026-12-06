import type { UseCase } from '../../usecase';
import type { AuthSession } from '../../auth/entities/session.entity';
import { ensureAuthenticated } from '../../auth/auth.utils';
import { AppError, DomainError } from '../../utils/error';
import type { BoosterPackRepository } from '../repositories/booster-pack.repository';
import type { CardRepository } from '../repositories/card.repository';
import type { EventEmitter } from '../../shared/eventEmitter';
import type { BoosterPackId } from '../entities/booster-pack.entity';
import { BoosterPackCardRerolledEvent } from '../events/boosterPackCardRerolled.event';
import { BOOSTER_PACKS_CATALOG } from '../card.constants';
import { assert, isDefined } from '@game/shared';

export interface RerollBoosterPackCardInput {
  packId: BoosterPackId;
  slot: number;
}

export interface RerollBoosterPackCardOutput {
  packId: BoosterPackId;
  slot: number;
  card: {
    blueprintId: string;
    isFoil: boolean;
  };
}

export class RerollBoosterPackCardUseCase
  implements UseCase<RerollBoosterPackCardInput, RerollBoosterPackCardOutput>
{
  static INJECTION_KEY = 'rerollBoosterPackCardUseCase' as const;

  constructor(
    protected ctx: {
      session: AuthSession | null;
      boosterPackRepo: BoosterPackRepository;
      cardRepo: CardRepository;
      eventEmitter: EventEmitter;
    }
  ) {}

  async execute(input: RerollBoosterPackCardInput): Promise<RerollBoosterPackCardOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const pack = await this.ctx.boosterPackRepo.getById(input.packId);
    assert(isDefined(pack), new AppError('Booster pack not found'));
    assert(
      pack.isOwnedBy(session.userId),
      new DomainError('Not authorized to reroll a card from this pack')
    );
    assert(pack.isOpened, new DomainError('Booster pack must be opened before rerolling'));
    assert(!pack.reroll, new DomainError('This booster pack was already rerolled'));
    assert(pack.isValidSlot(input.slot), new DomainError('Invalid booster pack slot'));

    const result = BOOSTER_PACKS_CATALOG[pack.packType].rerollCard(pack.content, input.slot);

    const originalCard = await this.ctx.cardRepo.findIdentical(
      session.userId,
      result.from.blueprintId,
      result.from.isFoil
    );
    assert(
      isDefined(originalCard) && originalCard.copiesOwned.value > 0,
      new DomainError('You no longer own the card you are trying to reroll')
    );
    originalCard.removeCopies(1);
    await this.ctx.cardRepo.save(originalCard);

    await this.ctx.cardRepo.create({
      ownerId: session.userId,
      blueprintId: result.to.blueprintId,
      isFoil: result.to.isFoil,
      copiesOwned: 1
    });

    pack.recordReroll(input.slot, result);
    await this.ctx.boosterPackRepo.save(pack);

    await this.ctx.eventEmitter.emit(
      BoosterPackCardRerolledEvent.EVENT_NAME,
      new BoosterPackCardRerolledEvent({
        userId: session.userId,
        packId: input.packId,
        packType: pack.packType,
        slot: input.slot,
        from: result.from,
        to: result.to
      })
    );

    return {
      packId: input.packId,
      slot: input.slot,
      card: { blueprintId: result.to.blueprintId, isFoil: result.to.isFoil }
    };
  }
}
