import { asClass } from 'awilix';
import { GameReadRepository, GameRepository } from './repositories/game.repository';
import {
  GamePlayerReadRepository,
  GamePlayerRepository
} from './repositories/gamePlayer.repository';
import { GameMapper } from './mappers/game.mapper';
import { GamePlayerMapper } from './mappers/gamePlayer.mapper';
import { CancelGameUseCase } from './usecases/cancelGame.usecase';
import { GameSubscribers } from './game.subscribers';
import { SetupRankedGameUsecase } from './usecases/setupRankedGame.usecase';
import { StartGameUseCase } from './usecases/startGame.usecase';
import { GetLiveGamesUseCase } from './usecases/getLiveGames.usecase';
import { GetGameInfosUseCase } from './usecases/getGameInfos.usecase';
import { GetSpectatorAccessUseCase } from './usecases/getSpectatorAccess.usecase';
import { SpectatorAccessService } from './services/spectatorAccess.service';
import { FinishGameUseCase } from './usecases/finishGame.usecase';
import { MarkGameReadyUseCase } from './usecases/markGameReady.usecase';
import { UpdateGameRatingsUseCase } from './usecases/updateGameRatings.usecase';
import {
  GameReplayReadRepository,
  GameReplayRepository
} from './repositories/gameReplay.repository';
import { GetGameReplayUseCase } from './usecases/getGameReplay.usecase';
import { GenerateReplayUploadUrlUseCase } from './usecases/generateReplayUploadUrl.usecase';
import { SaveGameReplayUseCase } from './usecases/saveGameReplay.usecase';
import { DiscardReplayUploadUseCase } from './usecases/discardReplayUpload.usecase';
import type { DependenciesMap } from '../shared/container';

export const queryDependencies: DependenciesMap = {
  [GameReadRepository.INJECTION_KEY]: { resolver: asClass(GameReadRepository) },
  [GamePlayerReadRepository.INJECTION_KEY]: {
    resolver: asClass(GamePlayerReadRepository)
  },
  [GameMapper.INJECTION_KEY]: { resolver: asClass(GameMapper) },
  [GamePlayerMapper.INJECTION_KEY]: { resolver: asClass(GamePlayerMapper) },
  [GetLiveGamesUseCase.INJECTION_KEY]: { resolver: asClass(GetLiveGamesUseCase) },
  [GetGameInfosUseCase.INJECTION_KEY]: { resolver: asClass(GetGameInfosUseCase) },
  [SpectatorAccessService.INJECTION_KEY]: { resolver: asClass(SpectatorAccessService) },
  [GetSpectatorAccessUseCase.INJECTION_KEY]: {
    resolver: asClass(GetSpectatorAccessUseCase)
  },
  [GameReplayReadRepository.INJECTION_KEY]: {
    resolver: asClass(GameReplayReadRepository)
  },
  [GetGameReplayUseCase.INJECTION_KEY]: { resolver: asClass(GetGameReplayUseCase) }
};

export const mutationDependencies: DependenciesMap = {
  [GameRepository.INJECTION_KEY]: { resolver: asClass(GameRepository) },
  [GamePlayerRepository.INJECTION_KEY]: { resolver: asClass(GamePlayerRepository) },
  [GameMapper.INJECTION_KEY]: { resolver: asClass(GameMapper) },
  [GamePlayerMapper.INJECTION_KEY]: { resolver: asClass(GamePlayerMapper) },
  [GameSubscribers.INJECTION_KEY]: { resolver: asClass(GameSubscribers), eager: true },
  [CancelGameUseCase.INJECTION_KEY]: { resolver: asClass(CancelGameUseCase) },
  [MarkGameReadyUseCase.INJECTION_KEY]: { resolver: asClass(MarkGameReadyUseCase) },
  [StartGameUseCase.INJECTION_KEY]: { resolver: asClass(StartGameUseCase) },
  [FinishGameUseCase.INJECTION_KEY]: { resolver: asClass(FinishGameUseCase) },
  [SetupRankedGameUsecase.INJECTION_KEY]: { resolver: asClass(SetupRankedGameUsecase) },
  [UpdateGameRatingsUseCase.INJECTION_KEY]: {
    resolver: asClass(UpdateGameRatingsUseCase)
  },
  [GameReplayRepository.INJECTION_KEY]: { resolver: asClass(GameReplayRepository) },
  [GenerateReplayUploadUrlUseCase.INJECTION_KEY]: {
    resolver: asClass(GenerateReplayUploadUrlUseCase)
  },
  [SaveGameReplayUseCase.INJECTION_KEY]: { resolver: asClass(SaveGameReplayUseCase) },
  [DiscardReplayUploadUseCase.INJECTION_KEY]: {
    resolver: asClass(DiscardReplayUploadUseCase)
  }
};
