import { DEFAULT_FOIL_EFFECT } from '@game/engine/src/card/foil-effects';
import { isDefined } from '@game/shared';
import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { CardId } from '../../card/entities/card.entity';
import { COSMETIC_KINDS } from '../../cosmetic/cosmetic.constants';
import type { OwnedCosmeticRepository } from '../../cosmetic/repositories/ownedCosmetic.repository';
import { type UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import { AppError, DomainError } from '../../utils/error';
import type { DeckId } from '../entities/deck.entity';
import type { DeckRepository } from '../repositories/deck.repository';

export interface UpdateDeckInput {
  deckId: DeckId;
  name: string;
  foilEffectId?: string;
  coverBlueprintId?: string;
  cards: Array<{ cardId: CardId; copies: number; foilEffectId?: string }>;
}

export interface UpdateDeckOutput {
  success: boolean;
}

export class UpdateDeckUseCase implements UseCase<UpdateDeckInput, UpdateDeckOutput> {
  static INJECTION_KEY = 'updateDeckUseCase' as const;

  constructor(
    private ctx: {
      deckRepo: DeckRepository;
      ownedCosmeticRepo: OwnedCosmeticRepository;
      session: AuthSession | null;
    }
  ) {}

  private async ensureOwnsFoilEffects(userId: UserId, input: UpdateDeckInput) {
    const effectIds = [input, ...input.cards]
      .map(({ foilEffectId }) => foilEffectId)
      .filter(isDefined)
      .filter(id => id !== DEFAULT_FOIL_EFFECT.id);
    if (effectIds.length === 0) return;

    const cosmetics = await this.ctx.ownedCosmeticRepo.getByOwnerId(userId);
    const ownedIds = cosmetics
      .filter(({ kind }) => kind === COSMETIC_KINDS.FOIL_EFFECT)
      .map(({ itemId }) => itemId);
    if (effectIds.some(id => !ownedIds.includes(id))) {
      throw new DomainError('You do not own this foil effect');
    }
  }

  async execute(input: UpdateDeckInput) {
    const session = ensureAuthenticated(this.ctx.session);

    const deck = await this.ctx.deckRepo.findById(input.deckId);
    if (!deck) throw new AppError(`Deck with id ${input.deckId} not found`);

    if (!deck.isOwnedBy(session.userId)) {
      throw new DomainError('You do not have permission to update this deck');
    }

    await this.ensureOwnsFoilEffects(session.userId, input);

    deck.update({
      name: input.name,
      foilEffectId: input.foilEffectId,
      coverBlueprintId: input.coverBlueprintId,
      cards: input.cards
    });
    await this.ctx.deckRepo.save(deck);

    return { success: true };
  }
}
