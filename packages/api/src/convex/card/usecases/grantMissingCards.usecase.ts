import { MAX_DECK_COPIES_PER_KIND } from '@game/engine/src/card/validators/standard.validator';
import { GIFT_KINDS, GIFT_SOURCES } from '../../gift/gift.constants';
import type { FeatureFlagReadRepository } from '../../featureFlag/repositories/featureFlag.repository';
import type { GiftRepository } from '../../gift/repositories/gift.repository';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import { AppError } from '../../utils/error';
import type { CardRepository } from '../repositories/card.repository';
import { collectableCards, cardsBySet } from '@game/engine/src/generated/cards';

export type GrantMissingCardsUseCaseInput = {
  userId: UserId;
};

export type GrantMissingCardsUseCaseOutput = {
  success: boolean;
  grantedCards: Array<{ blueprintId: string; copies: number }>;
};

export class GrantMissingCardsUseCase
  implements UseCase<GrantMissingCardsUseCaseInput, GrantMissingCardsUseCaseOutput>
{
  static INJECTION_KEY = 'grantMissingCardsUseCase';

  constructor(
    private ctx: {
      cardRepo: CardRepository;
      giftRepo: GiftRepository;
      featureFlagReadRepo: FeatureFlagReadRepository;
    }
  ) {}

  /** The copies in the gifts that the player hasn't opened yet: granting them again would give them twice. */
  private async getPendingCopies(userId: UserId) {
    const gifts = await this.ctx.giftRepo.getUnclaimedByReceiverId(userId);
    const copies = new Map<string, number>();

    for (const content of gifts.flatMap(gift => gift.contents)) {
      if (content.kind !== GIFT_KINDS.CARDS) continue;
      for (const { blueprintId, isFoil, amount } of content.cards) {
        if (isFoil) continue;
        copies.set(blueprintId, (copies.get(blueprintId) ?? 0) + amount);
      }
    }

    return copies;
  }

  async execute(
    input: GrantMissingCardsUseCaseInput
  ): Promise<GrantMissingCardsUseCaseOutput> {
    if (!(await this.ctx.featureFlagReadRepo.isEnabled('ALPHA_MISSING_CARDS_ACTION'))) {
      throw new AppError('Getting all missing cards is not available');
    }

    const pendingCopies = await this.getPendingCopies(input.userId);
    const cardsToGift: Array<{ blueprintId: string; copies: number }> = [];

    const allCardsDef = Object.values(cardsBySet).flat();

    for (const cardName of Object.values(collectableCards)) {
      const card = await this.ctx.cardRepo.findIdentical(input.userId, cardName, false);
      const copiesOwned =
        (card?.copiesOwned.value ?? 0) + (pendingCopies.get(cardName) ?? 0);
      const cardDef = allCardsDef.find(c => c.id === cardName);
      const MAX_COPIES = cardDef ? MAX_DECK_COPIES_PER_KIND[cardDef.kind] : 0;

      if (copiesOwned < MAX_COPIES) {
        const copiesNeeded = MAX_COPIES - copiesOwned;
        cardsToGift.push({ blueprintId: cardName, copies: copiesNeeded });
      }
    }

    if (cardsToGift.length > 0) {
      await this.ctx.giftRepo.create({
        receiverId: input.userId,
        source: GIFT_SOURCES.COMPENSATION,
        name: 'Collection Completion Gift',
        icon: 'gift-default',
        contents: [
          {
            kind: GIFT_KINDS.CARDS,
            cards: cardsToGift.map(card => ({
              blueprintId: card.blueprintId,
              isFoil: false,
              amount: card.copies
            }))
          }
        ]
      });
    }

    return { success: true, grantedCards: cardsToGift };
  }
}
