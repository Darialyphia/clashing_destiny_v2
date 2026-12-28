import type { UseCase } from '../../usecase';
import { isFeatureFlag } from '../featureFlag.constants';
import type { FeatureFlagReadRepository } from '../repositories/featureFlag.repository';

export type GetFeatureFlagInput = { key: string };

/** null for a flag that doesn't exist, like one that was removed but that an outdated client still asks for. */
export type GetFeatureFlagOutput = boolean | null;

export class GetFeatureFlagUseCase
  implements UseCase<GetFeatureFlagInput, GetFeatureFlagOutput>
{
  static INJECTION_KEY = 'getFeatureFlagUseCase' as const;

  constructor(private ctx: { featureFlagReadRepo: FeatureFlagReadRepository }) {}

  async execute({ key }: GetFeatureFlagInput): Promise<GetFeatureFlagOutput> {
    if (!isFeatureFlag(key)) return null;

    return this.ctx.featureFlagReadRepo.isEnabled(key);
  }
}
