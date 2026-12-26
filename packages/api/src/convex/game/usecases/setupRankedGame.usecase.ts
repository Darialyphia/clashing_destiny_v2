import type { DeckId } from '../../deck/entities/deck.entity';
import type { MatchmakingId } from '../../matchmaking/entities/matchmaking.entity';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import { GAME_TYPES } from '../game.constants';
import type { GameRepository } from '../repositories/game.repository';

export type SetupRankedGameInput = {
  matchmakingId: MatchmakingId;
  pair: [{ deckId: DeckId; userId: UserId }, { deckId: DeckId; userId: UserId }];
};

export type SetupRankedGameOutput = { success: boolean };

export class SetupRankedGameUsecase
  implements UseCase<SetupRankedGameInput, SetupRankedGameOutput>
{
  static INJECTION_KEY = 'setupRankedGameUsecase' as const;

  constructor(private ctx: { gameRepo: GameRepository }) {}

  async execute(input: SetupRankedGameInput) {
    await this.ctx.gameRepo.create(
      input.pair,
      {
        disableTurnTimers: false,
        teachingMode: false,
        omniscientSpectators: false
      },
      GAME_TYPES.MATCHMAKING,
      input.matchmakingId
    );

    return { success: true };
  }
}
