import { asClass } from 'awilix';
import type { DependenciesMap } from '../shared/container';
import {
  OwnedCosmeticReadRepository,
  OwnedCosmeticRepository
} from './repositories/ownedCosmetic.repository';
import { GetMyCosmeticsUseCase } from './usecases/getMyCosmetics.usecase';

export const queryDependencies = {
  [OwnedCosmeticReadRepository.INJECTION_KEY]: {
    resolver: asClass(OwnedCosmeticReadRepository)
  },
  [GetMyCosmeticsUseCase.INJECTION_KEY]: { resolver: asClass(GetMyCosmeticsUseCase) }
} as const satisfies DependenciesMap;

export const mutationDependencies = {
  [OwnedCosmeticRepository.INJECTION_KEY]: { resolver: asClass(OwnedCosmeticRepository) }
} as const satisfies DependenciesMap;
