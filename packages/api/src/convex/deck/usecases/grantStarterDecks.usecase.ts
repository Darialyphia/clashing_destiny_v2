import { type UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import { premadeDecks } from '../premadeDecks';
import type { DeckRepository } from '../repositories/deck.repository';

export interface GrantStarterDecksInput {
  userId: UserId;
}

export interface GrantStarterDecksOutput {
  success: boolean;
  grantedDeckIds: string[];
}

export class GrantStarterDecksUseCase
  implements UseCase<GrantStarterDecksInput, GrantStarterDecksOutput>
{
  static INJECTION_KEY = 'grantStarterDecksUseCase' as const;

  constructor(private ctx: { deckRepo: DeckRepository }) {}

  async execute(input: GrantStarterDecksInput) {
    const starterDecks = premadeDecks.filter(deck => deck.isGrantedOnAccountCreation);

    // Sequential on purpose: decks can share cards, and their copies must stack on the same document
    for (const deck of starterDecks) {
      await this.ctx.deckRepo.grantPremadeDeckToUser(deck.id, input.userId);
    }

    return { success: true, grantedDeckIds: starterDecks.map(deck => deck.id) };
  }
}
