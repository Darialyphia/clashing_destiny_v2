import {
  CARD_SETS,
  RARITIES,
  type CardSetId,
  type Rarity
} from '@game/engine/src/card/card.enums';
import type {
  BoosterPack,
  BoosterPackContents as EngineBoosterPackContents,
  BoosterPackRates,
  RerollRates,
  RerollResult
} from '@game/engine/src/card/booster/booster';
import { StandardBoosterPack } from '@game/engine/src/card/booster/standard.booster-pack';
import type { Values } from '@game/shared';
import { cardsBySet } from '@game/engine/src/generated/cards';

export const BOOSTER_PACK_STATUS = {
  PENDING: 'pending' as const,
  OPENED: 'opened' as const
} as const;
export type BoosterPackStatus = Values<typeof BOOSTER_PACK_STATUS>;
export type BoosterPackContents = ReturnType<BoosterPack['getContents']>;
export type { RerollResult };

export type BoosterPackCatalogEntry = {
  id: string;
  set: CardSetId;
  icon: string;
  name: string;
  packSize: number;
  packGoldCost: number;
  foilChance: number;
  enabled: boolean;
  rerollRates: RerollRates;
  getContents: () => BoosterPackContents;
  rerollCard: (contents: EngineBoosterPackContents, slot: number) => RerollResult;
  /** the published Pull Rates and Reroll Rates, from the same weights its packs are rolled with */
  getRates: () => BoosterPackRates;
};

// shared by a pack type's packs and its published Pull Rates, so they never drift apart
const evenRarityWeights = () => 1;

export const BOOSTER_PACKS_CATALOG = {
  CORE_STANDARD: {
    id: 'CORE_STANDARD',
    set: CARD_SETS.CORE,
    icon: 'core',
    name: 'Core Set Standard Booster',
    packSize: 8,
    packGoldCost: 100,
    foilChance: 0.05,
    enabled: true,
    // Placeholder values, to be tuned before release.
    rerollRates: {
      [RARITIES.COMMON]: {
        [RARITIES.COMMON]: 85,
        [RARITIES.RARE]: 12,
        [RARITIES.EPIC]: 2.5,
        [RARITIES.LEGENDARY]: 0.5
      },
      [RARITIES.RARE]: {
        [RARITIES.RARE]: 85,
        [RARITIES.EPIC]: 12,
        [RARITIES.LEGENDARY]: 3
      },
      [RARITIES.EPIC]: {
        [RARITIES.EPIC]: 90,
        [RARITIES.LEGENDARY]: 10
      },
      [RARITIES.LEGENDARY]: {
        [RARITIES.LEGENDARY]: 100
      }
    },
    getContents() {
      return new StandardBoosterPack(cardsBySet[this.set]).getContents({
        packSize: this.packSize,
        foilChance: this.foilChance,
        blueprintWeightModifier: () => 1,
        rarityWeightModifier: evenRarityWeights
      });
    },
    rerollCard(contents, slot) {
      return new StandardBoosterPack(cardsBySet[this.set]).reroll(contents, slot, {
        foilChance: this.foilChance,
        blueprintWeightModifier: () => 1,
        rerollRates: this.rerollRates
      });
    },
    getRates() {
      return StandardBoosterPack.getRates({
        rerollRates: this.rerollRates,
        rarityWeightModifier: evenRarityWeights
      });
    }
  }
} as const satisfies Record<string, BoosterPackCatalogEntry>;
export type PackType = keyof typeof BOOSTER_PACKS_CATALOG;

export const CRAFTING_COST_PER_RARITY: Record<Rarity, number> = {
  [RARITIES.COMMON]: 20,
  [RARITIES.RARE]: 50,
  [RARITIES.EPIC]: 200,
  [RARITIES.LEGENDARY]: 500,
  [RARITIES.BASIC]: 0,
  [RARITIES.TOKEN]: 0
};

export const MIN_COPIES_OWNED_TO_ALLOW_FOIL_UPGRADE = 2;
export const FOIL_CRAFTING_COST_MULTIPLIER = 3;

export const FOIL_UPGRADE_COST_PER_RARITY: Record<Rarity, number> = {
  [RARITIES.COMMON]:
    CRAFTING_COST_PER_RARITY[RARITIES.COMMON] * FOIL_CRAFTING_COST_MULTIPLIER -
    CRAFTING_COST_PER_RARITY[RARITIES.COMMON],
  [RARITIES.RARE]:
    CRAFTING_COST_PER_RARITY[RARITIES.RARE] * FOIL_CRAFTING_COST_MULTIPLIER -
    CRAFTING_COST_PER_RARITY[RARITIES.RARE],
  [RARITIES.EPIC]:
    CRAFTING_COST_PER_RARITY[RARITIES.EPIC] * FOIL_CRAFTING_COST_MULTIPLIER -
    CRAFTING_COST_PER_RARITY[RARITIES.EPIC],
  [RARITIES.LEGENDARY]:
    CRAFTING_COST_PER_RARITY[RARITIES.LEGENDARY] * FOIL_CRAFTING_COST_MULTIPLIER -
    CRAFTING_COST_PER_RARITY[RARITIES.LEGENDARY],
  [RARITIES.BASIC]: 0,
  [RARITIES.TOKEN]: 0
};

export const DECRAFTING_REWARD_PER_RARITY: Record<Rarity, number> = {
  [RARITIES.COMMON]: 10,
  [RARITIES.RARE]: 25,
  [RARITIES.EPIC]: 100,
  [RARITIES.LEGENDARY]: 250,
  [RARITIES.BASIC]: 0,
  [RARITIES.TOKEN]: 0
};

export const FOIL_DECRAFTING_REWARD_MULTIPLIER = 2;

export const MAX_COPIES_PER_CARD = 3;
