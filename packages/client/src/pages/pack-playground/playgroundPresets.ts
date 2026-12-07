import { RARITIES, type Rarity } from '@game/engine/src/card/card.enums';
import type { FakeCardChoice } from '@/card/components/packV2/fakePackSource';

/** The rarities a booster pack can hold. */
export const PACK_RARITIES: Rarity[] = [
  RARITIES.COMMON,
  RARITIES.RARE,
  RARITIES.EPIC,
  RARITIES.LEGENDARY
];

const PACK_SIZE = 8;

const slots = (
  rarities: Rarity[],
  isFoil: (index: number) => boolean = () => false
): FakeCardChoice[] =>
  rarities.map((rarity, index) => ({ rarity, isFoil: isFoil(index) }));

const commonsWith = (best: Rarity) =>
  slots([best, ...Array(PACK_SIZE - 1).fill(RARITIES.COMMON)]);

export type SlotPreset = { label: string; slots: () => FakeCardChoice[] };

export const SLOT_PRESETS: SlotPreset[] = [
  {
    label: 'All commons',
    slots: () => slots(Array(PACK_SIZE).fill(RARITIES.COMMON))
  },
  { label: 'Best: rare', slots: () => commonsWith(RARITIES.RARE) },
  { label: 'Best: epic', slots: () => commonsWith(RARITIES.EPIC) },
  { label: 'Best: legendary', slots: () => commonsWith(RARITIES.LEGENDARY) },
  {
    label: 'One of each',
    slots: () =>
      slots(
        [...PACK_RARITIES, ...PACK_RARITIES],
        index => index >= PACK_RARITIES.length
      )
  },
  {
    label: 'All foil legendaries',
    slots: () => slots(Array(PACK_SIZE).fill(RARITIES.LEGENDARY), () => true)
  },
  {
    label: 'Random',
    slots: () =>
      Array.from({ length: PACK_SIZE }, () => ({
        rarity: PACK_RARITIES[Math.floor(Math.random() * PACK_RARITIES.length)],
        isFoil: Math.random() < 0.2
      }))
  }
];
