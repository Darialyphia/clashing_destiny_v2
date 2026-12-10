import { asClass } from 'awilix';
import { UserReadRepository, UserRepository } from './repositories/user.repository';
import {
  UserSettingsReadRepository,
  UserSettingsRepository
} from './repositories/userSettings.repository';
import { UserMapper } from './mappers/user.mapper';
import { GetUserSettingsUseCase } from './usecases/getUserSettings.usecase';
import { SaveUserSettingsUseCase } from './usecases/saveUserSettings.usecase';
import { CheckInUseCase } from './usecases/checkIn.usecase';
import type { DependenciesMap } from '../shared/container';
import { AccountDataEraser } from './services/accountDataEraser.service';
import { DeleteAccountUseCase } from './usecases/deleteAccount.usecase';

export const queryDependencies = {
  [UserReadRepository.INJECTION_KEY]: { resolver: asClass(UserReadRepository) },
  [UserSettingsReadRepository.INJECTION_KEY]: {
    resolver: asClass(UserSettingsReadRepository)
  },
  [UserMapper.INJECTION_KEY]: { resolver: asClass(UserMapper) },
  [GetUserSettingsUseCase.INJECTION_KEY]: { resolver: asClass(GetUserSettingsUseCase) }
} as const satisfies DependenciesMap;

export const mutationDependencies = {
  [UserRepository.INJECTION_KEY]: { resolver: asClass(UserRepository) },
  [UserSettingsRepository.INJECTION_KEY]: { resolver: asClass(UserSettingsRepository) },
  [UserMapper.INJECTION_KEY]: { resolver: asClass(UserMapper) },
  [SaveUserSettingsUseCase.INJECTION_KEY]: { resolver: asClass(SaveUserSettingsUseCase) },
  [CheckInUseCase.INJECTION_KEY]: { resolver: asClass(CheckInUseCase) },
  [AccountDataEraser.INJECTION_KEY]: { resolver: asClass(AccountDataEraser) },
  [DeleteAccountUseCase.INJECTION_KEY]: { resolver: asClass(DeleteAccountUseCase) }
} as const satisfies DependenciesMap;
