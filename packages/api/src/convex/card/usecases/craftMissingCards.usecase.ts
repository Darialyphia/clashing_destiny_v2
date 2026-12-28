import type { UseCase } from '../../usecase';
import type { AuthSession } from '../../auth/entities/session.entity';
import { ensureAuthenticated } from '../../auth/auth.utils';
import type { CardRepository } from '../repositories/card.repository';
import type { CraftCardUseCase } from './craftCard.usecase';

export interface CraftMissingCardsInput {
  /** the copies the player wants to own, foil and regular together: not the copies to craft */
  cards: Array<{ blueprintId: string; copies: number }>;
}

export interface CraftMissingCardsOutput {
  craftedCopies: number;
  craftingShardsCost: number;
}

/**
 * Crafts the regular copies a player needs to own all these cards. What is missing is computed here, so asking twice
 * doesn't craft twice. It is all or nothing: the mutation is undone when a card can't be crafted or paid for.
 */
export class CraftMissingCardsUseCase
  implements UseCase<CraftMissingCardsInput, CraftMissingCardsOutput>
{
  static INJECTION_KEY = 'craftMissingCardsUseCase' as const;

  constructor(
    protected ctx: {
      session: AuthSession | null;
      cardRepo: CardRepository;
      craftCardUseCase: CraftCardUseCase;
    }
  ) {}

  async execute(input: CraftMissingCardsInput): Promise<CraftMissingCardsOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    const owned = new Map<string, number>();
    for (const card of await this.ctx.cardRepo.findByOwnerId(session.userId)) {
      const copies = owned.get(card.blueprintId) ?? 0;
      owned.set(card.blueprintId, copies + card.copiesOwned.value);
    }

    const output = { craftedCopies: 0, craftingShardsCost: 0 };
    for (const { blueprintId, copies } of input.cards) {
      let copiesOwned = owned.get(blueprintId) ?? 0;
      while (copiesOwned < copies) {
        const { craftingShardsCost } = await this.ctx.craftCardUseCase.execute({
          blueprintId,
          isFoil: false
        });
        copiesOwned++;
        output.craftedCopies++;
        output.craftingShardsCost += craftingShardsCost;
      }
      owned.set(blueprintId, copiesOwned);
    }

    return output;
  }
}
