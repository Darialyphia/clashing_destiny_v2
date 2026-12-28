import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type {
  GrantMissingCardsUseCase,
  GrantMissingCardsUseCaseOutput
} from './grantMissingCards.usecase';

/** Lets players complete their own collection. */
export class GrantMyMissingCardsUseCase
  implements UseCase<never, GrantMissingCardsUseCaseOutput>
{
  static INJECTION_KEY = 'grantMyMissingCardsUseCase' as const;

  constructor(
    private ctx: {
      session: AuthSession | null;
      grantMissingCardsUseCase: GrantMissingCardsUseCase;
    }
  ) {}

  async execute(): Promise<GrantMissingCardsUseCaseOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    return this.ctx.grantMissingCardsUseCase.execute({ userId: session.userId });
  }
}
