import type { AuthSession } from '../../auth/entities/session.entity';
import type { GameId } from '../../game/entities/game.entity';
import type { GameRepository } from '../../game/repositories/game.repository';
import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { MatchmakingRepository } from '../repositories/matchmaking.repository';
import type {
  JoinMatchmakingOutput,
  JoinMatchmakingUseCase
} from './joinMatchmaking.usecase';

export type PlayAgainInput = {
  gameId: GameId;
};

/**
 * Joins the queue a matchmaking game was paired in again, with the deck the player used in it.
 */
export class PlayAgainUseCase implements UseCase<PlayAgainInput, JoinMatchmakingOutput> {
  static INJECTION_KEY = 'playAgainUseCase' as const;

  constructor(
    private ctx: {
      session: AuthSession;
      gameRepo: GameRepository;
      matchmakingRepo: MatchmakingRepository;
      joinMatchmakingUseCase: JoinMatchmakingUseCase;
    }
  ) {}

  async execute(input: PlayAgainInput): Promise<JoinMatchmakingOutput> {
    const game = await this.ctx.gameRepo.getById(input.gameId);
    if (!game) throw new AppError('Game not found');

    const player = game.players.find(player => player.userId === this.ctx.session.userId);
    if (!player) throw new AppError('You did not play in this game');

    if (!game.matchmakingId)
      throw new AppError('This game was not played in matchmaking');
    const matchmaking = await this.ctx.matchmakingRepo.getById(game.matchmakingId);
    if (!matchmaking) throw new AppError('Matchmaking not found');

    return this.ctx.joinMatchmakingUseCase.execute({
      name: matchmaking.name,
      deckId: player.deckId
    });
  }
}
