import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { FoilEffectReadRepository } from '../repositories/foilEffect.repository';

/** The ids of the foil effects the player bought, without the default one that everybody has. */
export type GetMyFoilEffectsOutput = string[];

export class GetMyFoilEffectsUseCase implements UseCase<never, GetMyFoilEffectsOutput> {
  static INJECTION_KEY = 'getMyFoilEffectsUseCase' as const;

  constructor(
    private ctx: {
      foilEffectReadRepo: FoilEffectReadRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(): Promise<GetMyFoilEffectsOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    return this.ctx.foilEffectReadRepo.getOwnedIds(session.userId);
  }
}
