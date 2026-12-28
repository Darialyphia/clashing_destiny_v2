import { asClass } from 'awilix';
import type { DependenciesMap } from '../shared/container';
import { FeatureFlagReadRepository } from './repositories/featureFlag.repository';
import { GetFeatureFlagUseCase } from './usecases/getFeatureFlag.usecase';

export const queryDependencies = {
  [FeatureFlagReadRepository.INJECTION_KEY]: {
    resolver: asClass(FeatureFlagReadRepository)
  },
  [GetFeatureFlagUseCase.INJECTION_KEY]: { resolver: asClass(GetFeatureFlagUseCase) }
} as const satisfies DependenciesMap;

export const mutationDependencies = {
  [FeatureFlagReadRepository.INJECTION_KEY]: {
    resolver: asClass(FeatureFlagReadRepository)
  }
} as const satisfies DependenciesMap;
