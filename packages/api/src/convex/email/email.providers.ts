import { asClass } from 'awilix';
import type { DependenciesMap } from '../shared/container';
import { EmailService } from './services/email.service';

export const mutationDependencies = {
  [EmailService.INJECTION_KEY]: { resolver: asClass(EmailService) }
} as const satisfies DependenciesMap;
