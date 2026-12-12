import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import type { UseCase } from '../../usecase';
import type { OwnedCosmetic } from '../cosmetic.constants';
import type { OwnedCosmeticReadRepository } from '../repositories/ownedCosmetic.repository';

/** Those that everybody has, like the default foil effect, are not listed. */
export type GetMyCosmeticsOutput = OwnedCosmetic[];

export class GetMyCosmeticsUseCase implements UseCase<never, GetMyCosmeticsOutput> {
  static INJECTION_KEY = 'getMyCosmeticsUseCase' as const;

  constructor(
    private ctx: {
      ownedCosmeticReadRepo: OwnedCosmeticReadRepository;
      session: AuthSession | null;
    }
  ) {}

  async execute(): Promise<GetMyCosmeticsOutput> {
    const session = ensureAuthenticated(this.ctx.session);

    return this.ctx.ownedCosmeticReadRepo.getByOwnerId(session.userId);
  }
}
