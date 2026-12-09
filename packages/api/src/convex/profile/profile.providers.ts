import { asClass } from 'awilix';
import type { DependenciesMap } from '../shared/container';
import { GetProfileUseCase } from './usecases/getProfile.usecase';
import { GetMatchHistoryUseCase } from './usecases/getMatchHistory.usecase';

export const queryDependencies = {
  [GetProfileUseCase.INJECTION_KEY]: { resolver: asClass(GetProfileUseCase) },
  [GetMatchHistoryUseCase.INJECTION_KEY]: { resolver: asClass(GetMatchHistoryUseCase) }
} as const satisfies DependenciesMap;

export const mutationDependencies = {} as const satisfies DependenciesMap;
