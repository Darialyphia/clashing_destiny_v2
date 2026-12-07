import type { UseCase } from '../../usecase';
import { DomainError } from '../../utils/error';
import { BOOSTER_PACKS_CATALOG, type PackType } from '../card.constants';
import type { BoosterPackRates } from '@game/engine/src/card/booster/booster';
import { assert } from '@game/shared';

export interface GetBoosterPackRatesInput {
  packType: string;
}

export type GetBoosterPackRatesOutput = BoosterPackRates;

/**
 * The published rates of a pack type: its Pull Rates and Reroll Rates, in percent.
 * Public: some countries require these rates to be published.
 */
export class GetBoosterPackRatesUseCase
  implements UseCase<GetBoosterPackRatesInput, GetBoosterPackRatesOutput>
{
  static INJECTION_KEY = 'getBoosterPackRatesUseCase' as const;

  async execute(input: GetBoosterPackRatesInput): Promise<GetBoosterPackRatesOutput> {
    assert(
      input.packType in BOOSTER_PACKS_CATALOG,
      new DomainError(`Unknown booster pack type: ${input.packType}`)
    );

    return BOOSTER_PACKS_CATALOG[input.packType as PackType].getRates();
  }
}
