import { asClass } from 'awilix';
import {
  SessionReadRepository,
  SessionRepository
} from './repositories/session.repository';
import { LoginUseCase } from './usecases/login.usecase';
import { LogoutUseCase } from './usecases/logout.usecase';
import { RegisterUseCase } from './usecases/register.usecase';
import { GetSessionUserUseCase } from './usecases/getSessionUser.usecase';
import type { DependenciesMap } from '../shared/container';
import { PasswordResetTokenRepository } from './repositories/passwordResetToken.repository';
import { RequestPasswordResetUseCase } from './usecases/requestPasswordReset.usecase';
import { SendPasswordResetEmailUseCase } from './usecases/sendPasswordResetEmail.usecase';
import { ResetPasswordUseCase } from './usecases/resetPassword.usecase';
import { ChangePasswordUseCase } from './usecases/changePassword.usecase';

export const queryDependencies = {
  [SessionReadRepository.INJECTION_KEY]: { resolver: asClass(SessionReadRepository) },
  [GetSessionUserUseCase.INJECTION_KEY]: { resolver: asClass(GetSessionUserUseCase) }
} as const satisfies DependenciesMap;

export const mutationDependencies = {
  [SessionRepository.INJECTION_KEY]: { resolver: asClass(SessionRepository) },
  [LoginUseCase.INJECTION_KEY]: { resolver: asClass(LoginUseCase) },
  [LogoutUseCase.INJECTION_KEY]: { resolver: asClass(LogoutUseCase) },
  [RegisterUseCase.INJECTION_KEY]: { resolver: asClass(RegisterUseCase) },
  [PasswordResetTokenRepository.INJECTION_KEY]: {
    resolver: asClass(PasswordResetTokenRepository)
  },
  [RequestPasswordResetUseCase.INJECTION_KEY]: {
    resolver: asClass(RequestPasswordResetUseCase)
  },
  [SendPasswordResetEmailUseCase.INJECTION_KEY]: {
    resolver: asClass(SendPasswordResetEmailUseCase)
  },
  [ResetPasswordUseCase.INJECTION_KEY]: { resolver: asClass(ResetPasswordUseCase) },
  [ChangePasswordUseCase.INJECTION_KEY]: { resolver: asClass(ChangePasswordUseCase) }
} as const;
