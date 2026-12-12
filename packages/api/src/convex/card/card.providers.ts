import { asClass } from 'awilix';
import { CardReadRepository, CardRepository } from './repositories/card.repository';
import {
  FoilEffectReadRepository,
  FoilEffectRepository
} from './repositories/foilEffect.repository';
import { CardMapper } from './mappers/card.mapper';
import { GetMyCollectionUseCase } from './usecases/getMyCollection.usecase';
import { GetMyFoilEffectsUseCase } from './usecases/getMyFoilEffects.usecase';
import { GrantMissingCardsUseCase } from './usecases/grantMissingCards.usecase';
import { BoosterPackReadRepository } from './repositories/booster-pack-read.repository';
import { BoosterPackRepository } from './repositories/booster-pack.repository';
import { GetUnopenedPacksUseCase } from './usecases/getUnopenedPacks.usecase';
import { PurchaseBoosterPacksUseCase } from './usecases/purchaseBoosterPacks.usecase';
import { OpenBoosterPackUseCase } from './usecases/openBoosterPack.usecase';
import { CraftCardUseCase } from './usecases/craftCard.usecase';
import { DecraftCardUseCase } from './usecases/decraftCard.usecase';
import { DecraftExtraCardsUseCase } from './usecases/decraftExtraCards.usecase';
import type { DependenciesMap } from '../shared/container';
import { BoosterPackMapper } from './mappers/boosterPack.mapper';
import { UpgradeToFoilUseCase } from './usecases/upgradeToFoil.usecase';
import { RerollBoosterPackCardUseCase } from './usecases/rerollBoosterPackCard.usecase';
import { GetBoosterPackRatesUseCase } from './usecases/getBoosterPackRates.usecase';

export const queryDependencies = {
  [CardReadRepository.INJECTION_KEY]: { resolver: asClass(CardReadRepository) },
  [CardMapper.INJECTION_KEY]: { resolver: asClass(CardMapper) },
  [GetMyCollectionUseCase.INJECTION_KEY]: { resolver: asClass(GetMyCollectionUseCase) },
  [FoilEffectReadRepository.INJECTION_KEY]: {
    resolver: asClass(FoilEffectReadRepository)
  },
  [GetMyFoilEffectsUseCase.INJECTION_KEY]: { resolver: asClass(GetMyFoilEffectsUseCase) },
  [BoosterPackReadRepository.INJECTION_KEY]: {
    resolver: asClass(BoosterPackReadRepository)
  },
  [GetUnopenedPacksUseCase.INJECTION_KEY]: { resolver: asClass(GetUnopenedPacksUseCase) },
  [GetBoosterPackRatesUseCase.INJECTION_KEY]: {
    resolver: asClass(GetBoosterPackRatesUseCase)
  }
} as const satisfies DependenciesMap;

export const mutationDependencies = {
  [CardRepository.INJECTION_KEY]: { resolver: asClass(CardRepository) },
  [FoilEffectRepository.INJECTION_KEY]: { resolver: asClass(FoilEffectRepository) },
  [CardMapper.INJECTION_KEY]: { resolver: asClass(CardMapper) },
  [GrantMissingCardsUseCase.INJECTION_KEY]: {
    resolver: asClass(GrantMissingCardsUseCase)
  },
  [BoosterPackRepository.INJECTION_KEY]: { resolver: asClass(BoosterPackRepository) },
  [BoosterPackReadRepository.INJECTION_KEY]: {
    resolver: asClass(BoosterPackReadRepository)
  },
  [PurchaseBoosterPacksUseCase.INJECTION_KEY]: {
    resolver: asClass(PurchaseBoosterPacksUseCase)
  },
  [OpenBoosterPackUseCase.INJECTION_KEY]: { resolver: asClass(OpenBoosterPackUseCase) },
  [RerollBoosterPackCardUseCase.INJECTION_KEY]: {
    resolver: asClass(RerollBoosterPackCardUseCase)
  },
  [CraftCardUseCase.INJECTION_KEY]: { resolver: asClass(CraftCardUseCase) },
  [DecraftCardUseCase.INJECTION_KEY]: { resolver: asClass(DecraftCardUseCase) },
  [DecraftExtraCardsUseCase.INJECTION_KEY]: {
    resolver: asClass(DecraftExtraCardsUseCase)
  },
  [UpgradeToFoilUseCase.INJECTION_KEY]: { resolver: asClass(UpgradeToFoilUseCase) },
  [BoosterPackMapper.INJECTION_KEY]: { resolver: asClass(BoosterPackMapper) }
} as const satisfies DependenciesMap;
