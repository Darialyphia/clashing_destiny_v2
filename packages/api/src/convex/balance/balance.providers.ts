import { asClass } from 'awilix';
import type { DependenciesMap } from '../shared/container';
import {
  CardChangeReadRepository,
  CardChangeRepository
} from './repositories/cardChange.repository';
import { CardSnapshotRepository } from './repositories/cardSnapshot.repository';
import { GetRecentCardChangesUseCase } from './usecases/getRecentCardChanges.usecase';
import { RecordCardsUseCase } from './usecases/recordCards.usecase';

export const queryDependencies = {
  [CardChangeReadRepository.INJECTION_KEY]: {
    resolver: asClass(CardChangeReadRepository)
  },
  [GetRecentCardChangesUseCase.INJECTION_KEY]: {
    resolver: asClass(GetRecentCardChangesUseCase)
  }
} as const satisfies DependenciesMap;

export const mutationDependencies = {
  [CardChangeRepository.INJECTION_KEY]: { resolver: asClass(CardChangeRepository) },
  [CardSnapshotRepository.INJECTION_KEY]: { resolver: asClass(CardSnapshotRepository) },
  [RecordCardsUseCase.INJECTION_KEY]: { resolver: asClass(RecordCardsUseCase) }
} as const satisfies DependenciesMap;
