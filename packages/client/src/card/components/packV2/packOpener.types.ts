import type { Ref } from 'vue';
import type { BoosterPackCardEntry } from '@/card/composables/useBoosterPackApi';
import type { Rarity } from '@game/engine/src/card/card.enums';
import type { CardReveal } from './revealLadder';

/** An unopened Booster Pack waiting in the stack. */
export type UnopenedBoosterPack = {
  id: string;
  /** its pack type, e.g. CORE_STANDARD: the rates it was rolled with */
  type: string;
  icon: string;
};

export type OpenedBoosterPack = {
  packId: string;
  cards: BoosterPackCardEntry[];
};

/**
 * Where the opener gets its packs from: the real Convex calls, or fake packs in the dev playground.
 */
export interface BoosterPackSource {
  /** The unopened packs, or undefined while they load. */
  packs: Readonly<Ref<UnopenedBoosterPack[] | undefined>>;
  /** Opens a pack. Rejects if the pack could not be opened. */
  open(packId: string): Promise<OpenedBoosterPack>;
  /** Rerolls the card in `slot` of an opened pack. Rejects if the card could not be rerolled. */
  reroll(packId: string, slot: number): Promise<BoosterPackCardEntry>;
}

/** The visuals the opening sequence drives: the three.js scene in the app, a fake in tests. */
export interface OpenerStage {
  /** Snaps the held pack onto the altar and starts the build-up in a neutral color. */
  startCharge(pack: UnopenedBoosterPack): void;
  /** Switches the build-up to the best rarity in the pack; the tear comes in `remainingMs`. */
  setChargeRarity(rarity: Rarity, remainingMs: number): void;
  /** Tears the top off the pack and bursts the cards out. */
  tear(): void;
  /** Reseals the pack and flies it back to the stack. */
  reseal(): Promise<void>;
  /** The beat before an epic or legendary flip: the card in `slot` trembles or rises as time slows. */
  anticipateReveal(slot: number, reveal: CardReveal): void;
  /** The card in `slot` flips: plays its rarity's step of the reveal ladder. */
  revealCard(slot: number, reveal: CardReveal): void;
}
