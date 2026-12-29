import { asClass } from 'awilix';
import type { DependenciesMap } from '../shared/container';
import { ContestReadRepository } from './repositories/contest.repository';
import {
  ContestSubmissionReadRepository,
  ContestSubmissionRepository
} from './repositories/contestSubmission.repository';
import {
  ContestVoteReadRepository,
  ContestVoteRepository
} from './repositories/contestVote.repository';
import {
  GetContestResultsUseCase,
  GetContestStandingsUseCase
} from './usecases/getContestStandings.usecase';
import { GetContestSubmissionsUseCase } from './usecases/getContestSubmissions.usecase';
import { GetCurrentContestUseCase } from './usecases/getCurrentContest.usecase';
import { GetMyContestEntryUseCase } from './usecases/getMyContestEntry.usecase';
import { SubmitCardDesignUseCase } from './usecases/submitCardDesign.usecase';
import { VoteForSubmissionUseCase } from './usecases/voteForSubmission.usecase';

const readDependencies = {
  [ContestReadRepository.INJECTION_KEY]: { resolver: asClass(ContestReadRepository) },
  [ContestSubmissionReadRepository.INJECTION_KEY]: {
    resolver: asClass(ContestSubmissionReadRepository)
  },
  [ContestVoteReadRepository.INJECTION_KEY]: {
    resolver: asClass(ContestVoteReadRepository)
  }
} as const satisfies DependenciesMap;

export const queryDependencies = {
  ...readDependencies,
  [GetCurrentContestUseCase.INJECTION_KEY]: {
    resolver: asClass(GetCurrentContestUseCase)
  },
  [GetContestSubmissionsUseCase.INJECTION_KEY]: {
    resolver: asClass(GetContestSubmissionsUseCase)
  },
  [GetMyContestEntryUseCase.INJECTION_KEY]: {
    resolver: asClass(GetMyContestEntryUseCase)
  },
  [GetContestStandingsUseCase.INJECTION_KEY]: {
    resolver: asClass(GetContestStandingsUseCase)
  },
  [GetContestResultsUseCase.INJECTION_KEY]: {
    resolver: asClass(GetContestResultsUseCase)
  }
} as const satisfies DependenciesMap;

export const mutationDependencies = {
  ...readDependencies,
  [ContestSubmissionRepository.INJECTION_KEY]: {
    resolver: asClass(ContestSubmissionRepository)
  },
  [ContestVoteRepository.INJECTION_KEY]: { resolver: asClass(ContestVoteRepository) },
  [SubmitCardDesignUseCase.INJECTION_KEY]: { resolver: asClass(SubmitCardDesignUseCase) },
  [VoteForSubmissionUseCase.INJECTION_KEY]: {
    resolver: asClass(VoteForSubmissionUseCase)
  }
} as const satisfies DependenciesMap;
