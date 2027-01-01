import { DEFAULT_CARD_SKIN } from '@game/engine/src/card/card-skins';
import { DEFAULT_FOIL_EFFECT } from '@game/engine/src/card/foil-effects';
import { isDefined } from '@game/shared';
import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { CardId } from '../../card/entities/card.entity';
import type { CardRepository } from '../../card/repositories/card.repository';
import { COSMETIC_KINDS } from '../../cosmetic/cosmetic.constants';
import type { OwnedCosmeticRepository } from '../../cosmetic/repositories/ownedCosmetic.repository';
import { type UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import { AppError, DomainError } from '../../utils/error';
import type { Deck, DeckId } from '../entities/deck.entity';
import type { DeckRepository } from '../repositories/deck.repository';

export interface UpdateDeckInput {
  deckId: DeckId;
  name: string;
  foilEffectId?: string;
  coverBlueprintId?: string;
  cardSkinId?: string;
  boardSkinId?: string;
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
      cardRepo: CardRepository;
      ownedCosmeticRepo: OwnedCosmeticRepository;
      session: AuthSession | null;
    }
  ) {}

  private async ensureOwnsCosmetics(userId: UserId, input: UpdateDeckInput) {
    const effectIds = [input, ...input.cards]
      .map(({ foilEffectId }) => foilEffectId)
      .filter(isDefined)
      .filter(id => id !== DEFAULT_FOIL_EFFECT.id);
    const skinId =
      input.cardSkinId && input.cardSkinId !== DEFAULT_CARD_SKIN.id
        ? input.cardSkinId
        : null;
    const { boardSkinId } = input;
    if (effectIds.length === 0 && !skinId && !boardSkinId) return;

    const cosmetics = await this.ctx.ownedCosmeticRepo.getByOwnerId(userId);
    const ownedIds = (kind: string) =>
      cosmetics.filter(cosmetic => cosmetic.kind === kind).map(({ itemId }) => itemId);

    const ownedEffectIds = ownedIds(COSMETIC_KINDS.FOIL_EFFECT);
    if (effectIds.some(id => !ownedEffectIds.includes(id))) {
      throw new DomainError('You do not own this foil effect');
    }
    if (skinId && !ownedIds(COSMETIC_KINDS.CARD_SKIN).includes(skinId)) {
      throw new DomainError('You do not own this card skin');
    }
    if (boardSkinId && !ownedIds(COSMETIC_KINDS.BOARD_SKIN).includes(boardSkinId)) {
      throw new DomainError('You do not own this board');
    }
  }

  private async ensureOwnsCover(userId: UserId, deck: Deck, input: UpdateDeckInput) {
    const { coverBlueprintId } = input;
    // the deck keeps the cover it has even once the card is gone: it must not block its other changes
    if (!coverBlueprintId || coverBlueprintId === deck.coverBlueprintId) return;

    const copies = await Promise.all(
      [false, true].map(isFoil =>
        this.ctx.cardRepo.findIdentical(userId, coverBlueprintId, isFoil)
      )
    );
    if (!copies.some(isDefined)) {
      throw new DomainError('You do not own the card on the cover of this deck');
    }
  }

  async execute(input: UpdateDeckInput) {
    const session = ensureAuthenticated(this.ctx.session);

    const deck = await this.ctx.deckRepo.findById(input.deckId);
    if (!deck) throw new AppError(`Deck with id ${input.deckId} not found`);

    if (!deck.isOwnedBy(session.userId)) {
      throw new DomainError('You do not have permission to update this deck');
    }

    await this.ensureOwnsCosmetics(session.userId, input);
    await this.ensureOwnsCover(session.userId, deck, input);

    deck.update({
      name: input.name,
      foilEffectId: input.foilEffectId,
      coverBlueprintId: input.coverBlueprintId,
      cardSkinId: input.cardSkinId,
      boardSkinId: input.boardSkinId,
      cards: input.cards
    });
    await this.ctx.deckRepo.save(deck);

    return { success: true };
  }
}
