import { asClass } from 'awilix';
import type { DependenciesMap } from '../shared/container';
import {
  CompletedMissionReadRepository,
  CompletedMissionRepository
} from './repositories/completedMission.repository';
import { GetMissionProgressUseCase } from './usecases/getMissionProgress.usecase';
import { CompleteMissionUseCase } from './usecases/completeMission.usecase';
import { SkipTutorialUseCase } from './usecases/skipTutorial.usecase';

export const queryDependencies = {
  [CompletedMissionReadRepository.INJECTION_KEY]: {
    resolver: asClass(CompletedMissionReadRepository)
  },
  [GetMissionProgressUseCase.INJECTION_KEY]: {
    resolver: asClass(GetMissionProgressUseCase)
  }
} as const satisfies DependenciesMap;

export const mutationDependencies = {
  [CompletedMissionRepository.INJECTION_KEY]: {
    resolver: asClass(CompletedMissionRepository)
  },
  [CompleteMissionUseCase.INJECTION_KEY]: { resolver: asClass(CompleteMissionUseCase) },
  [SkipTutorialUseCase.INJECTION_KEY]: { resolver: asClass(SkipTutorialUseCase) }
} as const satisfies DependenciesMap;
