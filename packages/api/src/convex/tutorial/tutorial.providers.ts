import { asClass } from 'awilix';
import type { DependenciesMap } from '../shared/container';
import {
  TutorialProgressReadRepository,
  TutorialProgressRepository
} from './repositories/tutorialProgress.repository';
import { GetMissionProgressUseCase } from './usecases/getMissionProgress.usecase';
import { CompleteMissionUseCase } from './usecases/completeMission.usecase';
import { SkipTutorialUseCase } from './usecases/skipTutorial.usecase';

export const queryDependencies = {
  [TutorialProgressReadRepository.INJECTION_KEY]: {
    resolver: asClass(TutorialProgressReadRepository)
  },
  [GetMissionProgressUseCase.INJECTION_KEY]: {
    resolver: asClass(GetMissionProgressUseCase)
  }
} as const satisfies DependenciesMap;

export const mutationDependencies = {
  [TutorialProgressRepository.INJECTION_KEY]: {
    resolver: asClass(TutorialProgressRepository)
  },
  [CompleteMissionUseCase.INJECTION_KEY]: { resolver: asClass(CompleteMissionUseCase) },
  [SkipTutorialUseCase.INJECTION_KEY]: { resolver: asClass(SkipTutorialUseCase) }
} as const satisfies DependenciesMap;
