import { ref } from 'vue';
import type { Rarity } from '@game/engine/src/card/card.enums';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import type { BoosterPackCardEntry } from '@/card/composables/useBoosterPackApi';
import type {
  BoosterPackSource,
  UnopenedBoosterPack
} from './packOpener.types';

/** A card a fake pack deals: a given card, or any card of the given rarity. */
export type FakeCardChoice = {
  rarity: Rarity;
  blueprintId?: string;
  isFoil: boolean;
};

/** What the fake packs hold and how the fake server answers. Read on every call, so it can change between openings. */
export type FakePackConfig = {
  slots: FakeCardChoice[];
  /** The card every reroll returns. */
  reroll: FakeCardChoice;
  openDelayMs: number;
  openFails: boolean;
  rerollDelayMs: number;
  rerollFails: boolean;
};

export type FakePackSourceOptions = {
  /** The cards a choice by rarity picks from. */
  pool: CardBlueprint[];
  /** How many unopened packs the stack always holds. */
  stackSize?: number;
};

const wait = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

/** Fake packs for the dev playground: never calls the server and never spends a pack. */
export const createFakePackSource = (
  config: FakePackConfig,
  { pool, stackSize = 3 }: FakePackSourceOptions
): BoosterPackSource => {
  let packCount = 0;
  const freshPack = (): UnopenedBoosterPack => ({
    id: `fake-pack-${++packCount}`,
    // its Rates modal shows the real rates of the core pack
    type: 'CORE_STANDARD',
    icon: 'core'
  });
  const packs = ref(Array.from({ length: stackSize }, freshPack));

  const pickCard = (choice: FakeCardChoice): BoosterPackCardEntry => {
    const candidates = choice.blueprintId
      ? pool.filter(card => card.id === choice.blueprintId)
      : pool.filter(card => card.rarity === choice.rarity);
    const blueprint = candidates[Math.floor(Math.random() * candidates.length)];
    return { blueprint, isFoil: choice.isFoil };
  };

  return {
    packs,
    async open(packId) {
      await wait(config.openDelayMs);
      if (config.openFails) throw new Error('The fake pack failed to open');
      // the stack never runs out
      packs.value = [...packs.value.filter(p => p.id !== packId), freshPack()];
      return { packId, cards: config.slots.map(pickCard) };
    },
    async reroll() {
      await wait(config.rerollDelayMs);
      if (config.rerollFails) throw new Error('The fake reroll failed');
      return pickCard(config.reroll);
    }
  };
};
