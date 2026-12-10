import { asClass } from 'awilix';
import type { DependenciesMap } from '../shared/container';
import { OnlineStatusService } from './services/onlineStatus.service';

export const queryDependencies = {
  [OnlineStatusService.INJECTION_KEY]: { resolver: asClass(OnlineStatusService) }
} as const satisfies DependenciesMap;
